// V21: one WhatsApp template message through Meta's WhatsApp Cloud API (Graph API `POST /{PHONE_NUMBER_ID}/messages`).
// Never throws: every failure comes back as { ok: false, error } with any long number hidden, so a failing WhatsApp call
// can never break a page or another job. Nothing here logs; the caller logs counts only, never a phone number.

/** The Graph API version, in one place. */
export const GRAPH_VERSION = "v23.0";
export const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const TIMEOUT_MS = 15_000;

/** The four settings the owner adds in Vercel (Settings → Environment Variables). None has a default. */
export interface WhatsAppEnv {
  token: string | null; // WHATSAPP_TOKEN: the permanent access token of the Meta system user
  phoneNumberId: string | null; // WHATSAPP_PHONE_NUMBER_ID: the id of the SENDING number (not the number itself)
  enabled: boolean; // WHATSAPP_ALERTS_ENABLED: exactly "true" sends; anything else (or not set) is a dry run
  cronSecret: string | null; // CRON_SECRET: protects the job's address
}

export function readWhatsAppEnv(env: Record<string, string | undefined> = process.env): WhatsAppEnv {
  const v = (k: string) => {
    const x = env[k];
    return typeof x === "string" && x.trim() !== "" ? x.trim() : null;
  };
  return { token: v("WHATSAPP_TOKEN"), phoneNumberId: v("WHATSAPP_PHONE_NUMBER_ID"), enabled: env.WHATSAPP_ALERTS_ENABLED === "true", cronSecret: v("CRON_SECRET") };
}

/** Which of the settings needed to SEND are missing (names only, never values). */
export const missingForSending = (e: WhatsAppEnv) => [!e.token && "WHATSAPP_TOKEN", !e.phoneNumberId && "WHATSAPP_PHONE_NUMBER_ID"].filter((x): x is string => !!x);

/** Hide anything that looks like a phone number (7 or more digits, with or without spaces, dashes or a +). */
export function hideNumbers(text: string): string {
  return text.replace(/\+?\d[\d\s().-]{5,}\d/g, (m) => ((m.match(/\d/g) ?? []).length >= 7 ? "[number hidden]" : m));
}

/** "•••• 4821": only the last 4 digits of a number are ever shown on a screen. */
export const maskPhone = (e164: string | null | undefined) => (e164 ? `•••• ${e164.replace(/\D/g, "").slice(-4)}` : "—");

export interface SendDeps {
  fetchImpl?: typeof fetch;
  baseUrl?: string; // the tests point this at a fake WhatsApp server on this machine
}

export interface SendResult {
  ok: boolean;
  messageId: string | null;
  error: string | null; // plain words + WhatsApp's own message, numbers hidden
}

/**
 * Send one approved template to one number. `header` and `body` are the template's variables in order.
 * The number goes in the request only; it is never put in the result or in any error text.
 */
export async function sendTemplate(
  env: Pick<WhatsAppEnv, "token" | "phoneNumberId">,
  to: string,
  template: { name: string; lang: string; header: string[]; body: string[] },
  deps: SendDeps = {}
): Promise<SendResult> {
  const missing = missingForSending({ ...env, enabled: false, cronSecret: null });
  if (missing.length) return { ok: false, messageId: null, error: `Not set in Vercel: ${missing.join(", ")}` };
  const doFetch = deps.fetchImpl ?? fetch;
  const url = `${deps.baseUrl ?? GRAPH_BASE}/${encodeURIComponent(env.phoneNumberId!)}/messages`;
  const components: unknown[] = [];
  if (template.header.length) components.push({ type: "header", parameters: template.header.map((text) => ({ type: "text", text })) });
  if (template.body.length) components.push({ type: "body", parameters: template.body.map((text) => ({ type: "text", text })) });
  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: to.replace(/^\+/, ""),
    type: "template",
    template: { name: template.name, language: { code: template.lang }, components },
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await doFetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    let json: { messages?: { id?: string }[]; error?: { message?: string; code?: number; error_data?: { details?: string } } } = {};
    try { json = await res.json(); } catch { /* not JSON */ }
    const id = json.messages?.[0]?.id ?? null;
    if (res.ok && id) return { ok: true, messageId: id, error: null };
    const e = json.error;
    const words = e ? `${e.message ?? "error"}${e.code != null ? ` (code ${e.code})` : ""}${e.error_data?.details ? `: ${e.error_data.details}` : ""}` : `no message id in the answer`;
    return { ok: false, messageId: null, error: hideNumbers(`WhatsApp answered ${res.status}: ${words}`).slice(0, 500) };
  } catch (err) {
    const msg = (err as Error)?.name === "AbortError" ? `no answer from WhatsApp in ${TIMEOUT_MS / 1000} seconds` : `could not reach WhatsApp: ${(err as Error)?.message ?? String(err)}`;
    return { ok: false, messageId: null, error: hideNumbers(msg).slice(0, 500) };
  } finally {
    clearTimeout(timer);
  }
}
