// V21: the WhatsApp alert message, in plain short words (pure: no database, no network, safe to test).
// The alerts come from the app's own alert engine (lib/analytics/engine.ts alertsFor): the same alerts the Analytics board
// shows. This file only words them shortly, in English and Hindi: "BAB-4: 21 birds died on 16 Nov (usual 9)".
//
// WhatsApp rule that shapes the message: a template's variable text cannot contain a new line, a tab or more than 4 spaces
// in a row. So the list of alerts goes in ONE line: "1) … • 2) … • 3) …", and for "Both" each alert is
// "English / हिन्दी" (the Hindi right after the English, never on its own line).
import { feedStockWords, type Alert, type AlertKind } from "@/lib/analytics/engine";
import { KIND_TITLE } from "@/lib/analytics/today";
import { FARMS, isFarmCode } from "@/lib/farm";

// V22 B: a feed alert about one of Anil farm's four stocks names it ("Layer feed"); a whole-day box says "Feed" as before.
const STOCK_HI: Record<string, string> = { LAYER: "लेयर दाना", NEW_BIRD: "नई मुर्गी का दाना", GROWER: "ग्रोअर दाना", CHICK: "चूज़ों का दाना" };
const stockEn = (f: Record<string, unknown>): string => (typeof f.stock === "string" ? feedStockWords(f.stock) : "Feed");
const stockHi = (f: Record<string, unknown>): string => (typeof f.stock === "string" ? STOCK_HI[f.stock] ?? f.stock : "दाना");
/** V22b: "Layer + New bird feed" / "लेयर दाना + नई मुर्गी का दाना" for the feed check of several stocks together */
const stockList = (f: Record<string, unknown>): string[] => (typeof f.stocks === "string" ? f.stocks.split(",").filter(Boolean) : []);
const stocksEn = (f: Record<string, unknown>): string => `${stockList(f).map((s) => feedStockWords(s).replace(/ feed$/, "")).join(" + ")} feed`;
const stocksHi = (f: Record<string, unknown>): string => stockList(f).map((s) => STOCK_HI[s] ?? s).join(" + ");

export type RecipientLanguage = "en" | "hi" | "both";
export type Lang = "en" | "hi";

/** The two templates the owner adds in Meta's template manager (docs/WHATSAPP_SETUP.md has the exact text to paste). */
export const TEMPLATE_SUMMARY = "farm_alerts_summary";
export const TEMPLATE_NO_ENTRY = "farm_no_entry_reminder";
/** Meta's language codes for the two approved versions of each template ("English" and "Hindi" in the template manager). */
export const TEMPLATE_LANG: Record<Lang, string> = { en: "en", hi: "hi" };
/** "Both" uses the English template (its fixed words are English) with every alert line in English and then Hindi. */
export const templateLangFor = (l: RecipientLanguage): Lang => (l === "hi" ? "hi" : "en");

/** The list variable stays under this many characters (WhatsApp allows 1,024 for the whole message body). */
export const LIST_LIMIT = 900;

const MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MON_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
/** "22 Nov" / "22 नवंबर" */
export const dayWords = (iso: string, lang: Lang) => `${Number(iso.slice(8, 10))} ${(lang === "hi" ? MON_HI : MON_EN)[Number(iso.slice(5, 7)) - 1]}`;
/** "22 Nov 2026" / "22 नवंबर 2026" (the message header) */
export const dateWords = (iso: string, lang: Lang) => `${dayWords(iso, lang)} ${iso.slice(0, 4)}`;

const n = (x: number | string | null | undefined) => (typeof x === "number" ? x.toLocaleString("en-IN") : String(x ?? ""));
const whole = (x: number | string | null | undefined) => (typeof x === "number" ? (x > 0 && x < 1 ? "under 1" : Math.round(x).toLocaleString("en-IN")) : String(x ?? ""));
const wholeHi = (x: number | string | null | undefined) => (typeof x === "number" ? (x > 0 && x < 1 ? "1 से कम" : Math.round(x).toLocaleString("en-IN")) : String(x ?? ""));
const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const GROUP_HI: Record<string, string> = { Main: "मुख्य फ़्लॉक", Young: "नए फ़्लॉक" };

/** What a kind is called in Hindi when an alert has no numbers to word (an older alert, or a new kind). */
export const KIND_TITLE_HI: Partial<Record<AlertKind, string>> = {
  production_drop: "आम से कम अंडे दे रहा है",
  high_mortality: "में आम से ज़्यादा मौतें",
  low_feed_stock: "दाना बहुत कम है",
  egg_buildup: "अंडे बिना बिके जमा हो रहे हैं",
  bird_count_anomaly: "मुर्गियों की गिनती बिना लिखे बदली",
  feed_anomaly: "दाने का आंकड़ा ग़लत लगता है",
  missing_day: "आंकड़े नहीं हैं",
  flock_health: "बीमार हो सकता है: ज़्यादा मौतें और कम अंडे",
  feed_efficiency: "दाने से कम अंडे मिल रहे हैं",
  fcr: "दाने से आम से कम किलो अंडे मिल रहे हैं",
};

type Worder = (a: Alert, f: Record<string, number | string | null>, d: string, who: string) => string | null;

const EN: Record<AlertKind, Worder> = {
  production_drop: (a, f, d, who) => `${who}: ${n(f.hd)} eggs per 100 birds on ${d} (usual ${n(f.usual)})${f.twoDays != null ? ", low 2 days running" : ""}`,
  high_mortality: (a, f, d, who) => `${who}: ${n(f.deaths)} birds died on ${d} (usual ${whole(f.usual)})`,
  flock_health: (a, f, d, who) => `${who} may be sick: ${n(f.deaths)} deaths on 2 days (usual ${whole(f.usual)}) and eggs down ${n(f.fallPct)}% in a week. Call the vet`,
  feed_anomaly: (a, f, d, who) =>
    f.variant === "zero_feed" ? `${who}: no feed written for ${d} (usual ${n(f.usual)} bags)`
    : f.variant === "box" ? `Feed ${f.box}: ${n(f.used)} bags used on ${d}, but the sheds add up to ${n(f.rows)}`
    : f.variant === "stocks" ? `${stocksEn(f)}: ${n(f.used)} bags used on ${d}, but the flock rows add up to ${n(f.rows)}`
    : null,
  bird_count_anomaly: (a, f, d, who) => {
    const extra = num(f.extra);
    if (extra == null) return null;
    return `${who}: bird count ${n(f.from)} → ${n(f.to)} on ${d}, ${n(Math.abs(extra))} ${extra > 0 ? "more" : "fewer"} than the deaths explain${f.moved != null ? ", even after the move written" : ", no move written"}`;
  },
  low_feed_stock: (a, f, d) =>
    f.variant === "stock" ? `${stockEn(f)} is very low on ${d}: ${n(f.bags)} bags left, ${whole(f.perDay)} bags used a day`
    : f.variant === "shortfall" ? `${stockEn(f)}: less came in than was used, ${n(f.days)} days running (to ${d})`
    : null,
  egg_buildup: (a, f, d) => `${f.all ? "Eggs" : f.small ? "Small eggs" : "Big eggs"} piling up on ${d}: ${n(f.trays)} trays, ${n(f.days)} days of laying${f.sinceSale != null ? `, no Farmfresh sale for ${n(f.sinceSale)} days` : ""}`,
  feed_efficiency: (a, f, d) => `${f.group} flocks: feed is giving fewer eggs: ${n(f.now)} eggs per kg of feed in the 7 days to ${d}, ${n(f.before)} the week before (${n(f.pct)}% lower)`,
  fcr: (a, f, d) => {
    const parts: string[] = [];
    if (f.now != null) parts.push(`feed per kg of eggs (FCR) ${n(f.now)} in the 7 days to ${d}, worse than ${n(f.before)} the week before`);
    if (f.book != null) parts.push(parts.length ? (f.vsBook === f.now ? `the book says ${n(f.book)}` : `${n(f.vsBook)} against the book's ${n(f.book)}`) : `feed per kg of eggs (FCR) ${n(f.vsBook)} in the 7 days to ${d}, the book says ${n(f.book)}`);
    return parts.length ? `${f.group} flocks: ${parts.join("; ")}` : null;
  },
  missing_day: (a, f, d, who) =>
    f.variant === "no_rows" ? `No register figures for ${d}`
    : f.variant === "flock" ? `${who}: no figures for ${d}`
    : f.variant === "egg_section" ? `Egg stock: no ${f.section === "small" ? "small" : "big"}-egg page for ${d}`
    : f.variant === "feed_box" ? `No feed bag figures for ${d}`
    : null,
};

const HI: Record<AlertKind, Worder> = {
  production_drop: (a, f, d, who) => `${who}: ${d} को 100 मुर्गियों पर ${n(f.hd)} अंडे (आम तौर पर ${n(f.usual)})${f.twoDays != null ? ", लगातार 2 दिन कम" : ""}`,
  high_mortality: (a, f, d, who) => `${who}: ${d} को ${n(f.deaths)} मुर्गियाँ मरीं (आम तौर पर ${wholeHi(f.usual)})`,
  flock_health: (a, f, d, who) => `${who} बीमार हो सकता है: 2 दिन में ${String(f.deaths ?? "").replace(/ and /g, " और ")} मौतें (आम तौर पर ${wholeHi(f.usual)}) और एक हफ़्ते में अंडे ${n(f.fallPct)}% कम। डॉक्टर को बुलाएँ`,
  feed_anomaly: (a, f, d, who) =>
    f.variant === "zero_feed" ? `${who}: ${d} का दाना नहीं लिखा (आम तौर पर ${n(f.usual)} बोरी)`
    : f.variant === "box" ? `दाना ${f.box}: ${d} को ${n(f.used)} बोरी लिखी, पर शेडों का जोड़ ${n(f.rows)} है`
    : f.variant === "stocks" ? `${stocksHi(f)}: ${d} को ${n(f.used)} बोरी लिखी, पर मुर्गियों की लाइनों का जोड़ ${n(f.rows)} है`
    : null,
  bird_count_anomaly: (a, f, d, who) => {
    const extra = num(f.extra);
    if (extra == null) return null;
    return `${who}: ${d} को मुर्गियों की गिनती ${n(f.from)} से ${n(f.to)}, मौतों से ${n(Math.abs(extra))} ${extra > 0 ? "ज़्यादा" : "कम"}${f.moved != null ? ", लिखी बदली के बाद भी" : ", कोई बदली नहीं लिखी"}`;
  },
  low_feed_stock: (a, f, d) =>
    f.variant === "stock" ? `${d} को ${stockHi(f)} बहुत कम: ${n(f.bags)} बोरी बची, रोज़ ${wholeHi(f.perDay)} बोरी लगती है`
    : f.variant === "shortfall" ? `${stockHi(f)}: लगातार ${n(f.days)} दिन जितना लगा उससे कम आया (${d} तक)`
    : null,
  egg_buildup: (a, f, d) => `${d} को ${f.all ? "" : f.small ? "छोटे " : "बड़े "}अंडे जमा: ${n(f.trays)} ट्रे, ${n(f.days)} दिन का उत्पादन${f.sinceSale != null ? `, ${n(f.sinceSale)} दिन से फ़ार्मफ़्रेश को बिक्री नहीं` : ""}`,
  feed_efficiency: (a, f, d) => `${GROUP_HI[String(f.group)] ?? f.group}: दाने से कम अंडे: ${d} तक 7 दिन में 1 किलो दाने पर ${n(f.now)} अंडे, पिछले हफ़्ते ${n(f.before)} (${n(f.pct)}% कम)`,
  fcr: (a, f, d) => {
    const parts: string[] = [];
    if (f.now != null) parts.push(`1 किलो अंडे पर दाना (FCR) ${d} तक 7 दिन में ${n(f.now)}, पिछले हफ़्ते ${n(f.before)} से ख़राब`);
    if (f.book != null) parts.push(parts.length ? (f.vsBook === f.now ? `किताब में ${n(f.book)}` : `${n(f.vsBook)}, किताब में ${n(f.book)}`) : `1 किलो अंडे पर दाना (FCR) ${d} तक 7 दिन में ${n(f.vsBook)}, किताब में ${n(f.book)}`);
    return parts.length ? `${GROUP_HI[String(f.group)] ?? f.group}: ${parts.join("; ")}` : null;
  },
  missing_day: (a, f, d, who) =>
    f.variant === "no_rows" ? `${d} के रजिस्टर के आंकड़े नहीं हैं`
    : f.variant === "flock" ? `${who}: ${d} के आंकड़े नहीं`
    : f.variant === "egg_section" ? `अंडा स्टॉक: ${d} का ${f.section === "small" ? "छोटे" : "बड़े"} अंडों का पन्ना नहीं`
    : f.variant === "feed_box" ? `${d} के दाने की बोरियों के आंकड़े नहीं`
    : null,
};

/** A WhatsApp template variable cannot hold a new line, a tab or more than 4 spaces in a row. */
export const cleanParam = (s: string) => s.replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim();

/** One alert in short plain words. Hindi falls back to English when there is no Hindi wording. */
export function alertLine(a: Alert, lang: Lang): string {
  const d = dayWords(a.date, lang);
  const who = a.flockLabel ?? "Farm";
  const f = a.facts ?? {};
  const fromFacts = (lang === "hi" ? HI : EN)[a.kind]?.(a, f, d, who) ?? null;
  if (fromFacts) return cleanParam(fromFacts);
  if (lang === "hi") {
    const t = KIND_TITLE_HI[a.kind];
    if (!a.facts && t) return cleanParam(`${a.flockLabel ? `${a.flockLabel} ` : ""}${t} (${d})`);
    return alertLine(a, "en");
  }
  const title = KIND_TITLE[a.kind];
  return cleanParam(a.flockLabel ? `${a.flockLabel} ${title} (${d})` : `${title[0].toUpperCase()}${title.slice(1)} (${d})`);
}

/** The alert's line for a person: English, Hindi, or English then Hindi ("Both"). */
export function lineFor(a: Alert, lang: RecipientLanguage): string {
  if (lang === "both") {
    const en = alertLine(a, "en");
    const hi = alertLine(a, "hi");
    return en === hi ? en : `${en} / ${hi}`;
  }
  return alertLine(a, lang);
}

/**
 * How bad an alert is, bigger = worse (an alert already sent is sent again only if this number got bigger, e.g. the
 * day's deaths were corrected from 15 to 21). null = no measure (sent once).
 */
export function severityOf(a: Alert): number | null {
  const f = a.facts ?? {};
  const v = (x: unknown) => num(x);
  switch (a.kind) {
    case "production_drop": return v(f.drop);
    case "high_mortality": return v(f.deaths);
    case "flock_health": return v(f.fallPct);
    case "feed_anomaly": return f.variant === "box" || f.variant === "stocks" ? (v(f.used) != null && v(f.rows) != null ? Math.abs(v(f.used)! - v(f.rows)!) : null) : 1;
    case "bird_count_anomaly": return v(f.extra) != null ? Math.abs(v(f.extra)!) : null;
    case "low_feed_stock": return f.variant === "stock" && v(f.days) != null ? -v(f.days)! : null; // fewer days of feed = worse
    case "egg_buildup": return v(f.days);
    case "feed_efficiency": return v(f.pct);
    case "fcr": {
      const t = v(f.now) != null && v(f.before) ? (v(f.now)! / v(f.before)! - 1) * 100 : null;
      const b = v(f.vsBook) != null && v(f.book) ? (v(f.vsBook)! / v(f.book)! - 1) * 100 : null;
      return t == null && b == null ? null : Math.round(Math.max(t ?? -Infinity, b ?? -Infinity) * 10) / 10;
    }
    default: return null;
  }
}

export interface Summary {
  /** the template's variables, in order: header date, number of alerts, the list */
  header: string;
  count: string;
  list: string;
  /** alerts written out in the list */
  listed: Alert[];
  /** alerts only counted in "and N more" (the list was full) */
  counted: Alert[];
  lang: Lang;
}

const more = (k: number, lang: RecipientLanguage) => (lang === "hi" ? `और ${k} अलर्ट ऐप में` : lang === "both" ? `and ${k} more in the app / और ${k} अलर्ट ऐप में` : `and ${k} more in the app`);

/**
 * One message for one person: the newest alerts first, one numbered item each, joined into one line. When the list would
 * pass `limit` characters the OLDEST alerts are left out (never half a sentence) and "and N more in the app" is added.
 * Alerts of the same day keep the engine's order.
 */
export function buildSummary(alerts: Alert[], lang: RecipientLanguage, headerDay: string, limit = LIST_LIMIT): Summary {
  const sorted = alerts.map((a, i) => ({ a, i })).sort((x, y) => (x.a.date === y.a.date ? x.i - y.i : x.a.date < y.a.date ? 1 : -1)).map((x) => x.a);
  const sep = " • ";
  const listed: Alert[] = [];
  let list = "";
  for (let i = 0; i < sorted.length; i++) {
    const item = `${listed.length + 1}) ${lineFor(sorted[i], lang)}`;
    const next = list ? `${list}${sep}${item}` : item;
    const left = sorted.length - (i + 1);
    const tail = left > 0 ? `${sep}${more(left, lang)}` : "";
    if ((next + tail).length > limit && listed.length > 0) break;
    list = next;
    listed.push(sorted[i]);
  }
  const counted = sorted.slice(listed.length);
  if (counted.length) list = `${list}${sep}${more(counted.length, lang)}`;
  const tl = templateLangFor(lang);
  return { header: cleanParam(dateWords(headerDay, tl)), count: String(alerts.length), list: cleanParam(list), listed, counted, lang: tl };
}

// ---- V22: one message, a part per farm -------------------------------------------------------------------------------

/** "Anil farm" / "अनिल फ़ार्म" / "Anil farm / अनिल फ़ार्म" (a code that is not a farm, e.g. in the tests, is shown as it is). */
export function farmWords(farm: string, lang: RecipientLanguage): string {
  if (!isFarmCode(farm)) return farm;
  const f = FARMS[farm];
  return lang === "hi" ? f.hindi : lang === "both" ? `${f.short} / ${f.hindi}` : f.short;
}

export interface FarmAlert {
  farm: string;
  alert: Alert;
}
export interface FarmSummary extends Omit<Summary, "listed" | "counted"> {
  listed: FarmAlert[];
  counted: FarmAlert[];
}

/**
 * V22: one message for one person, with a part for each farm that has new alerts, in the order given (Yash farm first):
 * "Yash farm: 1) … • 2) … | Anil farm: 1) …". Every part starts with its farm's name, so every alert says which farm it is
 * about. When the list would pass `limit` characters the OLDEST alerts (of either farm) are left out whole and
 * "and N more in the app" is added at the end.
 */
export function buildFarmSummary(parts: { farm: string; alerts: Alert[] }[], lang: RecipientLanguage, headerDay: string, limit = LIST_LIMIT): FarmSummary {
  const items = parts.flatMap((p, fi) => p.alerts.map((a, i) => ({ farm: p.farm, alert: a, fi, i })));
  const sorted = [...items].sort((x, y) => (x.alert.date !== y.alert.date ? (x.alert.date < y.alert.date ? 1 : -1) : x.fi !== y.fi ? x.fi - y.fi : x.i - y.i));
  const sep = " • ";
  const render = (chosen: Set<(typeof items)[number]>, left: number) => {
    const sections: string[] = [];
    for (const [fi, p] of parts.entries()) {
      const mine = sorted.filter((x) => x.fi === fi && chosen.has(x));
      if (!mine.length) continue;
      sections.push(`${farmWords(p.farm, lang)}: ${mine.map((x, k) => `${k + 1}) ${lineFor(x.alert, lang)}`).join(sep)}`);
    }
    const body = sections.join(" | ");
    return left > 0 ? `${body}${sep}${more(left, lang)}` : body;
  };
  const chosen = new Set<(typeof items)[number]>();
  for (let i = 0; i < sorted.length; i++) {
    chosen.add(sorted[i]);
    if (render(chosen, sorted.length - (i + 1)).length > limit && chosen.size > 1) {
      chosen.delete(sorted[i]);
      break;
    }
  }
  const listed = sorted.filter((x) => chosen.has(x));
  const counted = sorted.filter((x) => !chosen.has(x));
  const tl = templateLangFor(lang);
  return {
    header: cleanParam(dateWords(headerDay, tl)),
    count: String(items.length),
    list: cleanParam(render(chosen, counted.length)),
    listed: listed.map((x) => ({ farm: x.farm, alert: x.alert })),
    counted: counted.map((x) => ({ farm: x.farm, alert: x.alert })),
    lang: tl,
  };
}

/** The reminder's {{1}}: "Anil farm on 29 Nov 2026", "Yash farm and Anil farm on 29 Nov 2026" / "अनिल फ़ार्म, 29 नवंबर 2026". */
export function reminderWords(farms: string[], date: string, lang: Lang): string {
  const names = farms.map((f) => farmWords(f, lang));
  const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} ${lang === "hi" ? "और" : "and"} ${names[names.length - 1]}` : names[0] ?? "";
  return cleanParam(lang === "hi" ? `${joined}, ${dateWords(date, lang)}` : `${joined} on ${dateWords(date, lang)}`);
}

/** The exact template text (also pasted into docs/WHATSAPP_SETUP.md); used by the tests to check sizes and the rules. */
export const TEMPLATE_TEXT = {
  [TEMPLATE_SUMMARY]: {
    en: { header: "Farm alerts for {{1}}", body: "New alerts from the farm app ({{1}}): {{2}} Open the app to see the numbers and what to do.", footer: "Sent by the farm app", button: "Open app" },
    hi: { header: "फ़ार्म अलर्ट: {{1}}", body: "फ़ार्म ऐप से नए अलर्ट ({{1}}): {{2}} पूरी जानकारी और क्या करना है, ऐप में देखें।", footer: "फ़ार्म ऐप से भेजा गया", button: "ऐप खोलें" },
  },
  [TEMPLATE_NO_ENTRY]: {
    en: { header: "Register reminder", body: "No register photos for {{1}} yet. Please send the day's register photos or enter the figures in the farm app.", footer: "Sent by the farm app", button: "Open app" },
    hi: { header: "रजिस्टर याद दिलाना", body: "रजिस्टर: {{1}} की फ़ोटो अभी तक नहीं आई हैं। कृपया आज के रजिस्टर की फ़ोटो भेजें या फ़ार्म ऐप में आंकड़े भरें।", footer: "फ़ार्म ऐप से भेजा गया", button: "ऐप खोलें" },
  },
} as const;

/** The text the person would read (template text with the variables filled in): for the tests and the size check. */
export function renderTemplate(name: keyof typeof TEMPLATE_TEXT, lang: Lang, header: string[], body: string[]): string {
  const t = TEMPLATE_TEXT[name][lang];
  const fill = (s: string, v: string[]) => s.replace(/\{\{(\d+)\}\}/g, (_, i) => v[Number(i) - 1] ?? "");
  return `${fill(t.header, header)}\n${fill(t.body, body)}\n${t.footer}\n[${t.button}]`;
}
