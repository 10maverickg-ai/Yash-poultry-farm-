import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import Link from "next/link";
import { farmShort, otherFarm } from "@/lib/farm";
import { pool } from "@/lib/db";
import { KIND_TITLE } from "@/lib/analytics/today";
import type { AlertKind } from "@/lib/analytics/engine";
import { maskPhone, readWhatsAppEnv, missingForSending, hideNumbers } from "@/lib/whatsapp/send";
import { tablesReady } from "@/lib/whatsapp/runner";
import { RecipientForm, TestSendForm } from "@/components/WhatsAppForms";
import { saveRecipient, sendTest, setRecipientActive } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "WhatsApp alerts" };

const LANG_WORDS: Record<string, string> = { en: "English", hi: "Hindi", both: "Both (English, then Hindi)" };
const STATUS_WORDS: Record<string, string> = { sent: "sent", counted: "sent as “and more” (the list was full)", failed: "failed", dry_run: "dry run: not sent" };
const when = (v: unknown) =>
  new Date(String(v instanceof Date ? v.toISOString() : v)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dm = (v: unknown) => {
  const s = v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : "";
  return s ? `${Number(s.slice(8, 10))} ${MON[Number(s.slice(5, 7)) - 1]}` : "";
};

interface Person { id: number; name: string; phone_e164: string; language: string; active: boolean }
interface Delivery { id: number; sent_at: Date; alert_key: string; status: string; error_text: string | null; kind: string | null; alert_date: Date | null; name: string | null; phone_e164: string | null; flock: string | null }

export default async function WhatsAppSettingsPage() {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/settings/whatsapp" />;
  const env = readWhatsAppEnv();
  const ready = await tablesReady(pool);
  let people: Person[] = [];
  let deliveries: Delivery[] = [];
  let readError = false;
  if (ready) {
    try {
      const [p, d] = await Promise.all([
        pool.query(`SELECT id, name, phone_e164, language, active FROM alert_recipients WHERE farm_code = $1 ORDER BY active DESC, id`, [farm]),
        pool.query(
          `SELECT d.id, d.sent_at, d.alert_key, d.status, d.error_text, d.kind, d.alert_date, r.name, r.phone_e164, f.display_label AS flock
             FROM alert_deliveries d
             LEFT JOIN alert_recipients r ON r.id = d.recipient_id
             LEFT JOIN flocks f ON f.flock_internal_id::text = split_part(d.alert_key, '|', 3)
            WHERE d.farm_code = $1
            ORDER BY d.sent_at DESC, d.id DESC
            LIMIT 50`,
          [farm]
        ),
      ]);
      people = p.rows as Person[];
      deliveries = d.rows as Delivery[];
    } catch {
      readError = true;
    }
  }
  const missing = missingForSending(env);
  const what = (d: Delivery) => {
    if (d.kind === "test") return "Test message";
    if (d.kind === "no_entry") return `Reminder: no register figures for ${dm(d.alert_date)}`;
    const t = KIND_TITLE[d.kind as AlertKind];
    if (!t) return d.kind ?? "alert";
    return `${d.flock ? `${d.flock} ${t}` : `${t[0].toUpperCase()}${t.slice(1)}`}${d.alert_date ? ` (${dm(d.alert_date)})` : ""}`;
  };
  const setting = (name: string, isSet: boolean, words?: string) => (
    <li>
      <code>{name}</code>: {isSet ? <span className="badge badge-active">set</span> : <span className="badge badge-flagged">not set</span>}
      {words ? <span className="muted"> {words}</span> : null}
    </li>
  );

  return (
    <>
      <h1>WhatsApp alerts · {farmShort(farm)}</h1>
      <p className="card" style={{ margin: "0 0 0.75rem" }}>
        Each farm has its own list of people. This list is for <b>{farmShort(farm)}</b>: the people on it get {farmShort(farm)}&apos;s alerts.
        Someone who should hear about both farms is added on both lists (switch to {farmShort(otherFarm(farm))} at the top and add them there
        too). They still get <b>one</b> message per run, with a part for each farm (&ldquo;{farmShort(farm)}: …&rdquo;).
      </p>
      <p className="muted">
        The app sends its alerts (the same ones the <Link href="/analytics#alerts">Analytics board</Link> shows) on WhatsApp twice a day, at about 8:30 in the morning and 8:30 in the evening (India time): one message per person, with every new alert in it. If nothing is new, no message is sent. In the evening, if no register figures came in for the day, a short reminder goes once.
      </p>

      <h2>Sending on or off</h2>
      <section className="card stack">
        {env.enabled ? (
          <p className="saved-banner" style={{ margin: 0 }}><b>Sending is ON.</b> {missing.length ? `But ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not set, so nothing can go out yet.` : "Alerts go out at the next run."}</p>
        ) : (
          <p className="flag-banner" style={{ margin: 0 }}><b>Sending is OFF (dry run).</b> The app only writes down what it would send (in the list at the bottom, as &ldquo;dry run&rdquo;). Nothing reaches WhatsApp.</p>
        )}
        <p style={{ margin: 0 }}>
          The on / off switch is kept in Vercel, not in the app, on purpose: nothing tapped here can start sending by mistake. To switch it on, set <code>WHATSAPP_ALERTS_ENABLED</code> to <code>true</code> in Vercel (Settings → Environment Variables) and redeploy. Any other value, or none, means off.
        </p>
        <ul className="wa-list">
          {setting("WHATSAPP_TOKEN", !!env.token, "the permanent token from Meta")}
          {setting("WHATSAPP_PHONE_NUMBER_ID", !!env.phoneNumberId, "the id of the sending number (from Meta, not the number itself)")}
          {setting("WHATSAPP_ALERTS_ENABLED", env.enabled, env.enabled ? "= true: sending" : "is not “true”: dry run")}
          {setting("CRON_SECRET", !!env.cronSecret, env.cronSecret ? "the twice-a-day job is protected" : "the twice-a-day job will not run until it is set")}
        </ul>
        <p className="muted an-tiny" style={{ margin: 0 }}>Only whether each one is set is shown here, never what it says. The setup steps are in the guide WHATSAPP_SETUP.md (in the app&apos;s docs folder).</p>
      </section>

      {!ready || readError ? (
        <p className="error-banner">
          {readError ? "The WhatsApp lists could not be read just now. Try again in a minute." : "The WhatsApp tables (migration 0054) are not in this database, so no one can be added and nothing is sent."}
        </p>
      ) : (
        <>
          <h2>Who gets the {farmShort(farm)} alerts</h2>
          <section className="card stack">
            <p className="muted an-tiny" style={{ margin: 0 }}>
              Do not add the business (sending) number here: it sends the messages and cannot also receive them. The owner&apos;s own number is optional and can be switched off at any time. These numbers are personal: they are kept in a locked table of the app&apos;s database (the public key cannot read it), and only the last 4 digits are ever shown.
            </p>
            {people.length === 0 && <p style={{ margin: 0 }}>No one yet. Add the first person below.</p>}
            {people.map((p) => (
              <div key={p.id} className="wa-person">
                <div className="wa-person-head">
                  <b>{p.name}</b> <span className="muted">{maskPhone(p.phone_e164)} · {LANG_WORDS[p.language] ?? p.language}</span>{" "}
                  {p.active ? <span className="badge badge-active">gets alerts</span> : <span className="badge">switched off</span>}
                </div>
                <form action={setRecipientActive}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="active" value={p.active ? "false" : "true"} />
                  <button type="submit" className="btn-secondary">{p.active ? "Switch off" : "Switch on"}</button>
                </form>
                <details>
                  <summary>Change {p.name}</summary>
                  <RecipientForm action={saveRecipient} person={{ id: p.id, name: p.name, language: p.language, active: p.active, masked: maskPhone(p.phone_e164) }} />
                </details>
              </div>
            ))}
            <details open={people.length === 0}>
              <summary>Add a person</summary>
              <RecipientForm action={saveRecipient} />
            </details>
          </section>

          <h2>Send a test message</h2>
          <section className="card stack">
            <p style={{ margin: 0 }}>Sends the alerts message with &ldquo;TEST&rdquo; in it to one person, to check the setup. It works as soon as the token and the phone number id are in Vercel, even while sending is off.</p>
            <TestSendForm action={sendTest} people={people.map((p) => ({ id: p.id, label: `${p.name} · ${maskPhone(p.phone_e164)}${p.active ? "" : " (switched off)"}` }))} ready={missing.length === 0} />
          </section>

          <h2>What was sent about {farmShort(farm)} (last 50)</h2>
          <section className="card stack">
            {deliveries.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Nothing yet. The first run writes its lines here (as &ldquo;dry run&rdquo; while sending is off).</p>
            ) : (
              <ul className="wa-list wa-deliveries">
                {deliveries.map((d) => (
                  <li key={d.id}>
                    <span className="muted">{when(d.sent_at)}</span> · {d.name ?? "someone removed"} <span className="muted">{maskPhone(d.phone_e164)}</span> · {what(d)} ·{" "}
                    <span className={d.status === "failed" ? "badge badge-flagged" : d.status === "sent" || d.status === "counted" ? "badge badge-active" : "badge"}>{STATUS_WORDS[d.status] ?? d.status}</span>
                    {d.error_text && <div className="muted an-tiny">{hideNumbers(d.error_text)}</div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}
