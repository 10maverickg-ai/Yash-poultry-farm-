// V21: Settings → WhatsApp alerts in a browser, and the job's address.   npx tsx scripts/whatsapp-screen-check.mts [base-url]
// Needs the app running (default http://localhost:3111; e.g. `npx next start -p 3111`) on the database in DATABASE_URL with
// migration 0054, and Playwright's Chromium (ENGINE=webkit for WebKit). SCREENS=<folder> also saves screenshots at 360, 390 and 820 px.
//   - the job's address refuses to run while CRON_SECRET is not set, refuses a wrong secret, and with the right one does a
//     dry run (a second copy of the app is started on port 3112 with a made-up CRON_SECRET; nothing is sent);
//   - add a person, change them (the number is kept when the box is left empty), a wrong number is refused in plain words,
//     the test message says what is missing, switch off;
//   - the page never has the full number in it (only the last 4 digits), also in the delivery list and its error text;
//   - no sideways scroll, fields 16 px or more, buttons 44 px or more, at 360, 390 and 820 px.
// The made-up number is created at run time and never printed. Leaves nothing behind.
/* eslint-disable @typescript-eslint/no-explicit-any -- Playwright is loaded at run time, untyped here */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";

const require = createRequire(import.meta.url);
const BASE = process.argv[2] ?? process.env.BASE ?? "http://localhost:3111";
const SCREENS = process.env.SCREENS;
const ENGINE = process.env.ENGINE ?? "chromium"; // ENGINE=webkit: iPhone Safari's engine, when installed
let pw: any;
try { pw = require("playwright"); } catch { console.log("SKIP  Playwright is not installed here: the screen check did not run"); process.exit(0); }
try { const r = await fetch(BASE + "/settings/whatsapp"); if (!r.ok) throw new Error(String(r.status)); } catch (e) { console.log(`SKIP  the app is not running at ${BASE} (${(e as Error).message}): start it, then run this check`); process.exit(0); }

const printed: string[] = [];
let bad = 0;
const FAKE = `+919${String(randomInt(0, 1e9)).padStart(9, "0")}`;
const forms = [FAKE, FAKE.slice(1), FAKE.slice(3), `${FAKE.slice(0, 3)} ${FAKE.slice(3, 8)} ${FAKE.slice(8)}`];
const leaks = (t: string) => forms.some((f) => t.includes(f));
const ok = (name: string, cond: boolean, detail = "") => { if (!cond) bad++; const l = `${cond ? "PASS" : "FAIL"}  ${name}${detail && !cond ? "  " + (leaks(detail) ? "(detail hidden: it has the number)" : detail.slice(0, 200)) : ""}`; printed.push(l); console.log(l); };

const { pool } = await import("../lib/db");
// V22: with no farm chosen the app shows Yash farm (DEFAULT_FARM); the person is added there
const { DEFAULT_FARM: ACTIVE_FARM, FARM_COOKIE } = await import("../lib/farm");
const { tablesReady } = await import("../lib/whatsapp/runner");
if (!(await tablesReady(pool as any))) { console.log("FAIL  migration 0054 is not applied in this database"); await pool.end(); process.exit(1); }

// ---- 1. the job's address
const r0 = await fetch(BASE + "/api/cron/whatsapp-alerts");
ok("job address: refuses to run while CRON_SECRET is not set (503)", r0.status === 503, String(r0.status));
const SECRET = `check-${randomUUID()}`;
const env: Record<string, string> = { ...(process.env as Record<string, string>), CRON_SECRET: SECRET };
for (const k of ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALERTS_ENABLED"]) delete env[k];
const second = spawn("npx", ["next", "start", "-p", "3112"], { env, stdio: "ignore", detached: true });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { up = (await fetch("http://localhost:3112/api/cron/whatsapp-alerts")).status > 0; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  ok("a second copy of the app started for the job checks", up);
  const a = await fetch("http://localhost:3112/api/cron/whatsapp-alerts");
  const b = await fetch("http://localhost:3112/api/cron/whatsapp-alerts", { headers: { authorization: "Bearer wrong" } });
  ok("job address: no secret → 401, wrong secret → 401", a.status === 401 && b.status === 401, `${a.status} ${b.status}`);
  const c = await fetch("http://localhost:3112/api/cron/whatsapp-alerts", { headers: { authorization: `Bearer ${SECRET}` } });
  const j = (await c.json().catch(() => ({}))) as any;
  ok("job address: the right secret runs it; WHATSAPP_ALERTS_ENABLED not set = dry run, nothing sent", c.status === 200 && j.mode === "dry_run" && j.sent === 0, JSON.stringify(j).slice(0, 200));
} finally {
  try { process.kill(-second.pid!, "SIGTERM"); } catch { /* already gone */ }
}

// ---- 2. the screen
const b = await pw[ENGINE].launch();
let personId: number | null = null;
try {
  const ctx = await b.newContext({ ...pw.devices["iPhone 13"], viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on("pageerror", (e: Error) => errs.push(e.message));
  await p.goto(BASE + "/settings/whatsapp", { waitUntil: "networkidle" });
  ok("the screen opens and says sending is off (dry run) with the 4 settings not set", /Sending is OFF \(dry run\)/.test(await p.innerText("main")) && (await p.locator("text=not set").count()) >= 4);
  // a wrong number: plain words, nothing saved
  const add = p.locator("details:has(summary:text('Add a person'))");
  if (!(await add.getAttribute("open").then((v: any) => v !== null))) await add.locator("summary").click();
  await add.locator("input[name=name]").fill("Check person");
  await add.locator("input[name=phone]").fill(FAKE.slice(3));
  await add.locator("button[type=submit]").click();
  await p.waitForSelector("text=Add the country code", { timeout: 15000 }).catch(() => null);
  ok("a number without +91 is refused: \"Add the country code in front …\"", (await p.locator("text=Add the country code").count()) > 0);
  ok("after a refusal the name typed is still there (nothing to type again)", (await add.locator("input[name=name]").inputValue()) === "Check person");
  ok("nothing was saved for the refused number", Number((await pool.query(`SELECT count(*) FROM alert_recipients WHERE farm_code = $1 AND name = 'Check person'`, [ACTIVE_FARM])).rows[0].count) === 0);
  // the real add
  await add.locator("input[name=phone]").fill(`${FAKE.slice(0, 3)} ${FAKE.slice(3, 8)} ${FAKE.slice(8)}`);
  await add.locator("select[name=language]").selectOption("both");
  await add.locator("button[type=submit]").click();
  await p.waitForSelector("text=Added Check person", { timeout: 15000 }).catch(() => null);
  ok("add a person: \"Added Check person\"", (await p.locator("text=Added Check person").count()) > 0);
  const row = (await pool.query(`SELECT id, phone_e164, language, active FROM alert_recipients WHERE farm_code = $1 AND name = 'Check person'`, [ACTIVE_FARM])).rows[0];
  personId = row ? Number(row.id) : null;
  ok("saved as +91 and 10 digits, Both, switched on", !!row && row.phone_e164 === FAKE && row.language === "both" && row.active === true);
  await p.goto(BASE + "/settings/whatsapp", { waitUntil: "networkidle" });
  let html = await p.content();
  ok("the page shows only the last 4 digits of the number", !leaks(html) && html.includes(`•••• ${FAKE.slice(-4)}`));
  // change: the number box is empty and keeps the number
  const ch = p.locator("details:has(summary:text('Change Check person'))");
  await ch.locator("summary").click();
  ok("the change form does not show the number (its box is empty)", (await ch.locator("input[name=phone]").inputValue()) === "");
  await ch.locator("select[name=language]").selectOption("en");
  await ch.locator("button[type=submit]").click();
  await p.waitForSelector("text=Saved the changes for Check person", { timeout: 15000 }).catch(() => null);
  const row2 = (await pool.query(`SELECT phone_e164, language FROM alert_recipients WHERE id = $1`, [personId])).rows[0];
  ok("change the language with the number box left empty: the number is kept", row2?.language === "en" && row2?.phone_e164 === FAKE);
  // the test message, without the settings
  await p.goto(BASE + "/settings/whatsapp", { waitUntil: "networkidle" });
  await p.locator("button:text('Send a test message')").click();
  await p.waitForSelector("text=Not sent:", { timeout: 20000 }).catch(() => null);
  const said = await p.innerText("main");
  ok("test message: says WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are not set in Vercel yet", /Not sent: WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are not set in Vercel yet/.test(said));
  // the delivery list: masked, and a number inside an error text is hidden on the screen too
  await pool.query(
    `INSERT INTO alert_deliveries (farm_code, alert_key, recipient_id, status, error_text, batch_id, kind, alert_date) VALUES
       ($1, 'egg_buildup|2026-11-27|farm', $2, 'dry_run', NULL, 'check', 'egg_buildup', '2026-11-27'),
       ($1, 'low_feed_stock|2026-11-26|farm', $2, 'sent', NULL, 'check', 'low_feed_stock', '2026-11-26'),
       ($1, 'no_entry|2026-11-28', $2, 'failed', $3, 'check', 'no_entry', '2026-11-28')`,
    [ACTIVE_FARM, personId, `WhatsApp answered 400: (#131026) Message undeliverable to ${FAKE}`]
  );
  await p.goto(BASE + "/settings/whatsapp", { waitUntil: "networkidle" });
  html = await p.content();
  const list = await p.innerText(".wa-deliveries");
  ok("what was sent: each line says who (last 4 digits), what and how it went", /Eggs are piling up unsold \(27 Nov\)/.test(list) && /dry run: not sent/.test(list) && /Reminder: no register figures for 28 Nov/.test(list) && /failed/.test(list) && list.includes(`•••• ${FAKE.slice(-4)}`));
  ok("what was sent: a number inside an error is hidden on the screen", !leaks(html) && /number hidden/.test(list));
  // switch off
  await p.locator("form:has(input[name=id][value='" + personId + "']) button:text('Switch off')").click();
  await p.waitForLoadState("networkidle");
  await p.waitForTimeout(500);
  ok("switch off: the person is shown as switched off", (await pool.query(`SELECT active FROM alert_recipients WHERE id = $1`, [personId])).rows[0]?.active === false && /switched off/.test(await p.innerText("main")));
  ok("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();

  // ---- V22: the lists are per farm. On Anil farm the person added on Yash farm is not listed and the page says which farm;
  // on Both the page asks to choose a farm first and has no form to add anyone.
  const host = new URL(BASE).hostname;
  for (const [choice, words] of [["APF", /Anil farm/], ["ALL", /Choose Yash farm or Anil farm/]] as const) {
    const c3 = await b.newContext({ ...pw.devices["iPhone 13"], viewport: { width: 390, height: 844 } });
    await c3.addCookies([{ name: FARM_COOKIE, value: choice, domain: host, path: "/" }]);
    const q = await c3.newPage();
    await q.goto(BASE + "/settings/whatsapp", { waitUntil: "networkidle" });
    const text = await q.innerText("main");
    ok(`${choice === "ALL" ? "Both" : "Anil farm"}: the page says ${choice === "ALL" ? "to choose a farm first" : "which farm it is for"}`, words.test(text), text.slice(0, 160));
    ok(`${choice === "ALL" ? "Both" : "Anil farm"}: the person added on Yash farm is not listed${choice === "ALL" ? " and nothing can be added" : ""}`, !/Check person/.test(text) && (choice !== "ALL" || (await q.locator("main input[name=phone]").count()) === 0));
    await c3.close();
  }

  // ---- 3. sizes at 360, 390 (phones) and 820 (iPad), with both forms open
  for (const w of [360, 390, 820]) {
    const c2 = await b.newContext(w === 820 ? { viewport: { width: 820, height: 1180 }, deviceScaleFactor: SCREENS ? 2 : 1, isMobile: true, hasTouch: true } : { ...pw.devices["iPhone 13"], viewport: { width: w, height: 844 }, deviceScaleFactor: SCREENS ? 2 : 1 });
    const q = await c2.newPage();
    await q.goto(BASE + "/settings/whatsapp", { waitUntil: "networkidle" });
    for (let i = 0; i < 10 && (await q.locator("details:not([open]) > summary").count()) > 0; i++) await q.locator("details:not([open]) > summary").first().click();
    await q.waitForTimeout(200);
    const m = await q.evaluate(`(() => {
      const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
      const fields = [...document.querySelectorAll("main input:not([type=hidden]):not([type=checkbox]), main select")].filter(vis);
      const buttons = [...document.querySelectorAll("main button, main summary")].filter(vis);
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: fields.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
        short: buttons.filter((e) => e.getBoundingClientRect().height < 44 - 0.5).map((e) => e.textContent.trim().slice(0, 30)),
        narrowFields: fields.filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5).length,
      };
    })()`) as any;
    ok(`${w}px: no sideways scroll, fields 16 px or more, every button and fold 44 px or taller`, m.overflow <= 0 && m.small === 0 && m.short.length === 0 && m.narrowFields === 0, JSON.stringify(m));
    if (SCREENS) {
      mkdirSync(SCREENS, { recursive: true });
      await q.evaluate("window.scrollTo(0, 0)");
      await q.screenshot({ path: `${SCREENS}/whatsapp-settings-${w}.png`, fullPage: true });
    }
    ok(`${w}px: the page has no number in it`, !leaks(await q.content()));
    await c2.close();
  }
} finally {
  await b.close();
  if (personId) {
    await pool.query(`DELETE FROM alert_deliveries WHERE recipient_id = $1`, [personId]);
    await pool.query(`DELETE FROM alert_recipients WHERE id = $1`, [personId]);
  }
  await pool.query(`DELETE FROM alert_recipients WHERE farm_code = $1 AND name = 'Check person'`, [ACTIVE_FARM]);
}
ok("nothing is left behind in the database", Number((await pool.query(`SELECT count(*) FROM alert_recipients WHERE farm_code = $1 AND name = 'Check person'`, [ACTIVE_FARM])).rows[0].count) === 0);
await pool.end();
ok("this script's own output has no number in it", !leaks(printed.join("\n")));
process.exit(bad ? 1 : 0);
