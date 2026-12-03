import { pool } from "@/lib/db";
import { FARM_CODES } from "@/lib/farm";
import { readWhatsAppEnv } from "@/lib/whatsapp/send";
import { runWhatsAppAlerts } from "@/lib/whatsapp/runner";

export const dynamic = "force-dynamic";
// one retry after a 30-second wait fits; a job on Vercel cannot wait the 10 minutes first asked for (see docs/DECISIONS.md, V21)
export const maxDuration = 60;

// V21: the WhatsApp alerts job, called by Vercel twice a day (web/vercel.json: 03:00 and 15:00 UTC = 08:30 and 20:30 India time).
// Vercel sends CRON_SECRET as "Authorization: Bearer <secret>". Unlike the weather job, this one REFUSES to run while
// CRON_SECRET is not set (it can message people). V22: both farms in one run (a farm without figures is skipped), one
// message per person with a part per farm. It answers with counts only: never a phone number, never alert text.
export async function GET(req: Request) {
  const env = readWhatsAppEnv();
  if (!env.cronSecret) return new Response("Not running: CRON_SECRET is not set in Vercel.", { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) return new Response("Not allowed", { status: 401 });
  try {
    const report = await runWhatsAppAlerts({ db: pool, env, farms: [...FARM_CODES], log: (line) => console.log(line) });
    return Response.json(report);
  } catch {
    // runWhatsAppAlerts never throws; this is only a last guard so the job can never error the deployment
    return Response.json({ ok: false, note: "The WhatsApp job stopped." }, { status: 200 });
  }
}
