// V21: the twice-a-day WhatsApp alerts job (called by app/api/cron/whatsapp-alerts at 08:30 and 20:30 India time).
//   1. Take the alerts the Analytics board shows for the latest day with figures (the app's own alert engine, alertsFor).
//   2. For each person switched on in Settings → WhatsApp alerts, leave out what was already sent to them (same alert key,
//      unless it got worse, e.g. deaths corrected from 15 to 21).
//   3. Put the rest in ONE message per person (template farm_alerts_summary). Nothing new = no message (no "all fine").
//   4. Evening run only: if today has no register figures and no photos waiting, send farm_no_entry_reminder once for today.
//   5. WHATSAPP_ALERTS_ENABLED not exactly "true" = dry run: nothing is sent, the deliveries are written as "dry_run".
//   6. A failed message is retried once after a short wait in the same run (default 30 seconds: a job on Vercel cannot wait
//      10 minutes); a message still failing is left as "failed" and its alerts go in the next run's message.
// Never throws, never logs a phone number: the log says only counts ("dry run: would send 3 alerts to 2 recipients").
import { randomUUID } from "node:crypto";
import type { Alert } from "@/lib/analytics/engine";
import { buildSummary, dateWords, severityOf, TEMPLATE_LANG, TEMPLATE_NO_ENTRY, TEMPLATE_SUMMARY, templateLangFor, type RecipientLanguage } from "./lines";
import { hideNumbers, missingForSending, sendTemplate, type SendDeps, type SendResult, type WhatsAppEnv } from "./send";

export interface Db {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
}

export interface Recipient {
  id: number;
  name: string;
  phone: string;
  language: RecipientLanguage;
}

export interface RunDeps {
  db: Db;
  env: WhatsAppEnv;
  farmCode: string;
  now?: Date;
  send?: SendDeps;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
  /** the alerts and the day they are for; default: the engine's alerts for the latest day with figures */
  loadAlerts?: () => Promise<{ asOf: string | null; alerts: Alert[] }>;
  /** true when the day has register figures or photos waiting to be read; default: asks the database */
  hasEntriesFor?: (date: string) => Promise<boolean>;
}

export interface RunReport {
  mode: "live" | "dry_run";
  slot: "morning" | "evening";
  today: string;
  asOf: string | null;
  alerts: number; // alerts the engine shows for asOf
  newAlerts: number; // distinct alerts that went (or would go) to at least one person
  recipients: number; // people switched on
  messages: number; // summary messages sent (or that would be sent)
  sent: number;
  failed: number;
  retried: number;
  reminder: "not the evening run" | "figures are in" | "sent" | "dry_run" | "failed" | "already sent" | "no one to send to";
  notes: string[];
}

export const DEFAULT_RETRY_DELAY_MS = 30_000;
const DAY_MS = 86_400_000;
const addDays = (iso: string, k: number) => new Date(Date.parse(iso + "T00:00:00Z") + k * DAY_MS).toISOString().slice(0, 10);
export const istParts = (now: Date) => {
  const t = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours() };
};

export async function tablesReady(db: Db): Promise<boolean> {
  try {
    const r = await db.query(`SELECT to_regclass('public.alert_recipients') IS NOT NULL AS a, to_regclass('public.alert_deliveries') IS NOT NULL AS b`);
    return !!r.rows[0]?.a && !!r.rows[0]?.b;
  } catch {
    return false;
  }
}

export async function activeRecipients(db: Db, farmCode: string): Promise<Recipient[]> {
  const r = await db.query(`SELECT id, name, phone_e164, language FROM alert_recipients WHERE farm_code = $1 AND active ORDER BY id`, [farmCode]);
  return r.rows.map((x) => ({ id: Number(x.id), name: String(x.name), phone: String(x.phone_e164), language: (x.language as RecipientLanguage) ?? "both" }));
}

interface Row { key: string; status: "sent" | "counted" | "failed" | "dry_run"; severity: number | null; kind: string | null; date: string | null }

async function record(db: Db, farmCode: string, recipientId: number, batchId: string, messageId: string | null, error: string | null, rows: Row[]) {
  if (!rows.length) return;
  try {
    await db.query(
      `INSERT INTO alert_deliveries (farm_code, alert_key, recipient_id, status, provider_message_id, error_text, batch_id, severity, kind, alert_date)
       SELECT $1, k, $2, s, $3, $4, $5, sev, kd, d::date FROM unnest($6::text[], $7::text[], $8::numeric[], $9::text[], $10::text[]) AS t(k, s, sev, kd, d)`,
      [farmCode, recipientId, messageId, error ? hideNumbers(error).slice(0, 500) : null, batchId, rows.map((r) => r.key), rows.map((r) => r.status), rows.map((r) => r.severity), rows.map((r) => r.kind), rows.map((r) => r.date)]
    );
  } catch {
    // the delivery list could not be written: the message itself is not affected
  }
}

/** Alerts not yet sent to this person (or worse than when sent). A dry run is compared with earlier dry runs only. */
export async function newFor(db: Db, farmCode: string, recipientId: number, alerts: Alert[], live: boolean): Promise<Alert[]> {
  if (!alerts.length) return [];
  const done = live ? ["sent", "counted"] : ["dry_run"];
  const r = await db.query(
    `SELECT alert_key, severity FROM alert_deliveries WHERE farm_code = $1 AND recipient_id = $2 AND alert_key = ANY($3::text[]) AND status = ANY($4::text[])`,
    [farmCode, recipientId, alerts.map((a) => a.key), done]
  );
  const prev = new Map<string, number>();
  for (const x of r.rows) {
    const k = String(x.alert_key);
    const s = x.severity == null ? -Infinity : Number(x.severity);
    prev.set(k, Math.max(prev.get(k) ?? -Infinity, s));
  }
  return alerts.filter((a) => {
    if (!prev.has(a.key)) return true;
    const sev = severityOf(a);
    return sev != null && sev > prev.get(a.key)! + 1e-9; // sent again only when it got worse
  });
}

async function defaultLoadAlerts(today: string): Promise<{ asOf: string | null; alerts: Alert[] }> {
  const [{ loadEngineInput }, { buildFarmCtx }, { alertsFor, lastDayOfData }] = await Promise.all([import("@/lib/analytics/load"), import("@/lib/analytics/ctx"), import("@/lib/analytics/engine")]);
  const { ctx } = buildFarmCtx(await loadEngineInput());
  if (!ctx.dates.length) return { asOf: null, alerts: [] };
  const asOf = lastDayOfData(ctx);
  return { asOf, alerts: asOf >= addDays(today, -1) ? alertsFor(ctx, asOf) : [] }; // older figures: the runner sends nothing for them anyway
}

async function defaultHasEntries(db: Db, farmCode: string, date: string): Promise<boolean> {
  const r = await db.query(`SELECT 1 FROM daily_production WHERE farm_code = $1 AND date = $2 AND deleted_at IS NULL LIMIT 1`, [farmCode, date]);
  if (r.rows.length) return true;
  try {
    const q = await db.query(`SELECT 1 FROM upload_queue WHERE farm_code = $1 AND (entered_date = $2 OR page_date = $2) AND status IN ('waiting', 'reading', 'needs_review') LIMIT 1`, [farmCode, date]);
    return q.rows.length > 0;
  } catch {
    return false;
  }
}

interface Job {
  recipient: Recipient;
  template: { name: string; lang: string; header: string[]; body: string[] };
  rowsIfSent: Row[];
  rowsIfFailed: Row[];
  what: "summary" | "reminder";
}

export async function runWhatsAppAlerts(deps: RunDeps): Promise<RunReport> {
  const now = deps.now ?? new Date();
  const { date: today, hour } = istParts(now);
  const live = deps.env.enabled;
  const log = deps.log ?? (() => {});
  const report: RunReport = { mode: live ? "live" : "dry_run", slot: hour >= 14 ? "evening" : "morning", today, asOf: null, alerts: 0, newAlerts: 0, recipients: 0, messages: 0, sent: 0, failed: 0, retried: 0, reminder: "not the evening run", notes: [] };
  try {
    if (!(await tablesReady(deps.db))) {
      report.notes.push("The WhatsApp tables are not in the database yet (migration 0054): nothing to do.");
      log(`WhatsApp alerts: ${report.notes[0]}`);
      return report;
    }
    const people = await activeRecipients(deps.db, deps.farmCode);
    report.recipients = people.length;
    const loaded = await (deps.loadAlerts ?? (() => defaultLoadAlerts(today)))();
    report.asOf = loaded.asOf;
    report.alerts = loaded.alerts.length;
    // only today's or yesterday's figures: when the register stops, old alerts are not sent again (the reminder covers it)
    if (loaded.asOf && loaded.asOf < addDays(today, -1)) {
      report.notes.push(`The latest figures are for ${loaded.asOf}, older than yesterday: no alerts sent for them.`);
      loaded.alerts = [];
    }
    if (!people.length) report.notes.push("No one is switched on in Settings → WhatsApp alerts.");

    const jobs: Job[] = [];
    const newKeys = new Set<string>();
    for (const p of people) {
      const fresh = await newFor(deps.db, deps.farmCode, p.id, loaded.alerts, live);
      if (!fresh.length || !loaded.asOf) continue;
      const s = buildSummary(fresh, p.language, loaded.asOf);
      fresh.forEach((a) => newKeys.add(a.key));
      const row = (a: Alert, status: Row["status"]): Row => ({ key: a.key, status, severity: severityOf(a), kind: a.kind, date: a.date });
      jobs.push({
        recipient: p,
        what: "summary",
        template: { name: TEMPLATE_SUMMARY, lang: TEMPLATE_LANG[s.lang], header: [s.header], body: [s.count, s.list] },
        rowsIfSent: [...s.listed.map((a) => row(a, "sent")), ...s.counted.map((a) => row(a, "counted"))],
        rowsIfFailed: fresh.map((a) => row(a, "failed")),
      });
    }
    report.newAlerts = newKeys.size;
    report.messages = jobs.length;

    // the evening run: a reminder when today has nothing in yet
    if (report.slot === "evening") {
      const has = await (deps.hasEntriesFor ?? ((d: string) => defaultHasEntries(deps.db, deps.farmCode, d)))(today);
      if (has) report.reminder = "figures are in";
      else if (!people.length) report.reminder = "no one to send to";
      else {
        const key = `no_entry|${today}`;
        let any = false;
        for (const p of people) {
          const r = await deps.db.query(`SELECT 1 FROM alert_deliveries WHERE farm_code = $1 AND recipient_id = $2 AND alert_key = $3 AND status = ANY($4::text[]) LIMIT 1`, [deps.farmCode, p.id, key, live ? ["sent"] : ["dry_run"]]);
          if (r.rows.length) continue;
          any = true;
          const lang = templateLangFor(p.language);
          const row = (status: Row["status"]): Row => ({ key, status, severity: null, kind: "no_entry", date: today });
          jobs.push({ recipient: p, what: "reminder", template: { name: TEMPLATE_NO_ENTRY, lang: TEMPLATE_LANG[lang], header: [], body: [dateWords(today, lang)] }, rowsIfSent: [row("sent")], rowsIfFailed: [row("failed")] });
        }
        report.reminder = any ? (live ? "sent" : "dry_run") : "already sent";
      }
    }

    if (!live) {
      for (const j of jobs) await record(deps.db, deps.farmCode, j.recipient.id, randomUUID(), null, null, j.rowsIfSent.map((r) => ({ ...r, status: "dry_run" })));
      log(`WhatsApp alerts: dry run: would send ${report.newAlerts} alerts to ${report.messages} recipients${jobs.some((j) => j.what === "reminder") ? `, and the no-figures reminder to ${jobs.filter((j) => j.what === "reminder").length}` : ""} (WHATSAPP_ALERTS_ENABLED is not "true")`);
      return report;
    }

    // live: send every message once, then wait once and retry the ones that failed (once)
    const configMissing = missingForSending(deps.env).length > 0;
    const attempt = async (j: Job): Promise<SendResult> => sendTemplate(deps.env, j.recipient.phone, j.template, deps.send);
    const failedJobs: { j: Job; res: SendResult; batch: string }[] = [];
    const ok = new Set<Job>();
    for (const j of jobs) {
      const batch = randomUUID();
      const res = await attempt(j);
      if (res.ok) {
        await record(deps.db, deps.farmCode, j.recipient.id, batch, res.messageId, null, j.rowsIfSent);
        report.sent++;
        ok.add(j);
      } else {
        await record(deps.db, deps.farmCode, j.recipient.id, batch, null, res.error, j.rowsIfFailed);
        failedJobs.push({ j, res, batch });
      }
    }
    if (failedJobs.length && !configMissing) {
      await (deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms))))(deps.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);
      for (const f of failedJobs) {
        report.retried++;
        const res = await attempt(f.j);
        if (res.ok) {
          await record(deps.db, deps.farmCode, f.j.recipient.id, f.batch, res.messageId, null, f.j.rowsIfSent);
          report.sent++;
          ok.add(f.j);
        } else {
          await record(deps.db, deps.farmCode, f.j.recipient.id, f.batch, null, `after one retry: ${res.error}`, f.j.rowsIfFailed);
          report.failed++;
        }
      }
    } else report.failed += failedJobs.length;
    if (report.reminder === "sent" && jobs.some((j) => j.what === "reminder" && !ok.has(j))) report.reminder = "failed";
    if (configMissing && jobs.length) report.notes.push(`Not set in Vercel: ${missingForSending(deps.env).join(", ")}: nothing could be sent.`);
    log(`WhatsApp alerts: ${report.sent} of ${jobs.length} messages sent (${report.newAlerts} new alerts, ${report.failed} failed after ${report.retried} retries)`);
    return report;
  } catch (err) {
    report.notes.push(`The job stopped: ${hideNumbers((err as Error)?.message ?? String(err)).slice(0, 300)}`);
    log(`WhatsApp alerts: ${report.notes[report.notes.length - 1]}`);
    return report;
  }
}

/** Settings → "Send a test message": the summary template with "TEST" in it, to one person, even while alerts are off. */
export async function sendTestMessage(deps: Pick<RunDeps, "db" | "env" | "farmCode" | "send">, recipientId: number): Promise<{ ok: boolean; words: string }> {
  try {
    const missing = missingForSending(deps.env);
    if (missing.length) return { ok: false, words: `Not sent: ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not set in Vercel yet (see the setup guide, step 4).` };
    // the screen has no login yet (like every screen): at most one test a minute and 20 a day, so it cannot be used to spam
    const recent = await deps.db.query(
      `SELECT count(*) FILTER (WHERE sent_at > now() - interval '60 seconds') AS minute, count(*) AS day FROM alert_deliveries WHERE farm_code = $1 AND kind = 'test' AND sent_at > now() - interval '24 hours'`,
      [deps.farmCode]
    );
    if (Number(recent.rows[0]?.minute ?? 0) > 0) return { ok: false, words: "Not sent: a test message went less than a minute ago. Wait a minute, then try again." };
    if (Number(recent.rows[0]?.day ?? 0) >= 20) return { ok: false, words: "Not sent: 20 test messages were sent today already. Try again tomorrow." };
    const r = await deps.db.query(`SELECT id, name, phone_e164, language FROM alert_recipients WHERE farm_code = $1 AND id = $2`, [deps.farmCode, recipientId]);
    if (!r.rows.length) return { ok: false, words: "Not sent: choose a person first." };
    const p = r.rows[0];
    const lang = templateLangFor((p.language as RecipientLanguage) ?? "both");
    const res = await sendTemplate(deps.env, String(p.phone_e164), { name: TEMPLATE_SUMMARY, lang: TEMPLATE_LANG[lang], header: ["TEST"], body: ["TEST", "TEST: a test message from the farm app. Nothing to do."] }, deps.send);
    await record(deps.db, deps.farmCode, Number(p.id), randomUUID(), res.messageId, res.ok ? null : res.error, [{ key: `test|${new Date().toISOString()}`, status: res.ok ? "sent" : "failed", severity: null, kind: "test", date: null }]);
    return res.ok ? { ok: true, words: `Test message sent to ${String(p.name)}. It should arrive on WhatsApp within a minute.` } : { ok: false, words: `Not sent: ${res.error}` };
  } catch (err) {
    return { ok: false, words: `Not sent: ${hideNumbers((err as Error)?.message ?? String(err)).slice(0, 200)}` };
  }
}
