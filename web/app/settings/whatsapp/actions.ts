"use server";

import { getFarm, writeFarm } from "@/lib/farmRequest";
import { forFarm, CHOOSE_FARM_FIRST } from "@/lib/farm";

// V21: Settings → WhatsApp alerts. Add / change / switch off a person, and "Send a test message".
// A number is only ever written to alert_recipients; it is never returned to the screen in full, never logged, never in a URL.
import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { readWhatsAppEnv } from "@/lib/whatsapp/send";
import { sendTestMessage, tablesReady } from "@/lib/whatsapp/runner";

export interface FormState { ok: boolean; message: string }

const NO_TABLES: FormState = { ok: false, message: "Not saved: the WhatsApp tables (migration 0054) are not in this database." };
const LANGS = new Set(["en", "hi", "both"]);

/** Add a person (no id) or change one (id). An empty number when changing keeps the number already saved. */
export async function saveRecipient(_prev: FormState | null, form: FormData): Promise<FormState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    if (!(await tablesReady(pool))) return NO_TABLES;
    const id = Number(form.get("id") ?? 0) || null;
    const name = String(form.get("name") ?? "").trim().slice(0, 60);
    const language = String(form.get("language") ?? "both");
    const active = form.get("active") === "on";
    const phoneIn = String(form.get("phone") ?? "");
    if (!name) return { ok: false, message: "Write a name (for example Papa)." };
    if (!LANGS.has(language)) return { ok: false, message: "Choose English, Hindi or Both." };
    let e164: string | null = null;
    if (!id || phoneIn.trim() !== "") {
      const p = normalizePhone(phoneIn);
      if (!p.ok) return { ok: false, message: p.message };
      e164 = p.e164;
    }
    if (id) {
      const r = await pool.query(
        `UPDATE alert_recipients SET name = $3, language = $4, active = $5, phone_e164 = COALESCE($6, phone_e164) WHERE farm_code = $1 AND id = $2`,
        [farm, id, name, language, active, e164]
      );
      if (!r.rowCount) return { ok: false, message: "That person is not in the list any more." };
    } else {
      await pool.query(`INSERT INTO alert_recipients (farm_code, name, phone_e164, language, active) VALUES ($1, $2, $3, $4, $5)`, [farm, name, e164, language, active]);
    }
    revalidatePath("/settings/whatsapp");
    return { ok: true, message: forFarm(farm, id ? `Saved the changes for ${name}.` : `Added ${name}.${active ? " They get the alerts from the next run." : " Switched off for now."}`) };
  } catch (err) {
    if ((err as { code?: string })?.code === "23505") return { ok: false, message: "This number is already in the list." };
    return { ok: false, message: "Not saved just now: try again in a minute." };
  }
}

/** The on / off button next to a person. */
export async function setRecipientActive(form: FormData): Promise<void> {
  try {
    const farm = await writeFarm();
    const id = Number(form.get("id") ?? 0);
    const active = form.get("active") === "true";
    if (id) await pool.query(`UPDATE alert_recipients SET active = $3 WHERE farm_code = $1 AND id = $2`, [farm, id, active]);
  } catch {
    // the list shows the saved state; nothing else to do
  }
  revalidatePath("/settings/whatsapp");
}

/** "Send a test message" to ONE person: works as soon as the token and phone number id are in Vercel, even with alerts off. */
export async function sendTest(_prev: FormState | null, form: FormData): Promise<FormState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was sent.` };
  try {
    if (!(await tablesReady(pool))) return { ok: false, message: "Not sent: the WhatsApp tables (migration 0054) are not in this database." };
    const id = Number(form.get("recipient") ?? 0);
    if (!id) return { ok: false, message: "Choose who gets the test message." };
    const r = await sendTestMessage({ db: pool, env: readWhatsAppEnv(), farmCode: farm }, id);
    revalidatePath("/settings/whatsapp");
    return { ok: r.ok, message: r.words };
  } catch {
    return { ok: false, message: "Not sent just now: try again in a minute." };
  }
}
