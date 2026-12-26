// V20: the phone bottom bar stays at the bottom of the screen on every page.   npx tsx scripts/layout-check.mts [base-url]
// Needs the app running (default http://localhost:3111; e.g. `npx next start -p 3111`) and Playwright's Chromium.
// ENGINE=webkit runs the same in WebKit (iPhone Safari's engine) when it is installed. TEXT=100,125 checks bigger text too.
//
// For every page at 360 and 390 px (iPhone sizes, iPhone user agent) it fails when:
//   - the page is wider than the screen (documentElement.scrollWidth > clientWidth), naming what sticks out — on iPhone
//     Safari that widens the layout viewport and drags the fixed bar into the middle of the screen;
//   - the bar's bottom edge is not the screen's bottom edge (at the top, after scrolling to the middle and to the end);
//   - the bar is wider than the screen, an item is narrower than 44 px, or a label is cut ("Analytics" at 360 px);
//   - the bar sits inside a parent with a transform / filter / contain / will-change / clipped overflow;
//   - the last thing on the page is hidden under the bar when scrolled to the end (a part hidden on purpose for screen
//     readers, clipped to nothing, does not count: it is never seen);
//   - a text field's font is under 16 px (iPhone Safari zooms in when it is tapped, and the bar is then off the bottom);
//   - the page errors.
// It also opens the Share / Download menu and a Feed formulas card (the ingredient table) and checks again.
//
// V22: every page is opened for each farm choice (the "farm" cookie: Yash farm, Anil farm, Both; FARMS= takes the codes from lib/farm.ts and ALL, comma-separated) at
// 360 and 390 px (iPhone) and 820 px (iPad, WIDTHS=360,390,820). It also fails when the farm switch is missing, does not have
// three buttons, a button is under 44 px or its name is cut, the switch sticks out, the button that is on is not the farm
// chosen, or the farm strip (the farm's name) is not at the top of the screen after scrolling.
//
// V23 (A5): it also fails when TEXT SITS ON TEXT, which the checks above never saw (the owner's iPhone, 4 Dec 2026: the
// "Both farms" month table and the Meds list). On every page, farm choice and width (now 360, 390, 430 and 820 px), with the
// page at the top, it takes the box of every line of visible text (text in buttons, table cells and chips included) and fails:
//   - OVERLAP: two text boxes that are not the same text cover each other by more than 2 px both across and down. A box is the
//     text's own line, its height cut to the font size (so tight line spacing is not an overlap). Text in a fixed bar or in a
//     panel that floats over the page with its own background (a menu) is only compared with text in the same bar or panel;
//   - CLIPPED: text cut by a parent that hides what does not fit (overflow hidden / clip, or a fixed height), by more than 2 px;
//     a "…" on purpose (text-overflow: ellipsis) and the parts hidden on purpose for screen readers do not count; a box that
//     scrolls (overflow auto / scroll) is not a cut;
//   - OUT OF ITS BOX: text that runs out of its button, chip or table cell by more than 2 px.
// OVERLAP=0 turns these three off (the older checks still run).
//
// V24: a fold inside a closed fold (the Analytics "Why?" inside a closed flock row or the closed Details) is not shown, its title
// included; before, its title was measured as if it were on screen.
/* eslint-disable @typescript-eslint/no-explicit-any -- Playwright is loaded at run time, untyped here */
import { createRequire } from "node:module";
import { BOTH, BOTH_INFO, FARM_CODES, FARM_COOKIE, FARMS, parseFarmChoice, type FarmChoice } from "../lib/farm.ts";

const require = createRequire(import.meta.url);
const BASE = process.argv[2] ?? process.env.BASE ?? "http://localhost:3111";
const ENGINE = process.env.ENGINE ?? "chromium";
const WIDTHS = (process.env.WIDTHS ?? "360,390,430,820").split(",").map(Number);
const CHOICES: FarmChoice[] = (process.env.FARMS ?? [...FARM_CODES, BOTH].join(",")).split(",").map((c) => parseFarmChoice(c.trim()));
const switchWords = (c: FarmChoice) => (c === "ALL" ? BOTH_INFO.short : FARMS[c].short);
const TEXT = (process.env.TEXT ?? "100").split(",").map(Number);
// PAGES=/analytics/targets,/sales checks only those pages again (the extra menu checks are skipped then)
const ONLY = process.env.PAGES ? process.env.PAGES.split(",").map((x) => x.trim()) : null;
// OPEN=1 (V24) opens every fold (<details>) on the page before checking it
const OPEN = process.env.OPEN === "1";

let pw: any;
try { pw = require("playwright"); } catch { console.log("SKIP  Playwright is not installed here: the layout check did not run"); process.exit(0); }
try { const r = await fetch(BASE + "/today"); if (!r.ok) throw new Error(String(r.status)); } catch (e) { console.log(`SKIP  the app is not running at ${BASE} (${(e as Error).message}): start it, then run this check`); process.exit(0); }

let bad = 0;
const ok = (name: string, cond: boolean, detail = "") => { if (!cond) bad++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`); };

// every page of the app; pages that need an id take the first one linked from their list page
const STATIC = ["/", "/today", "/analytics", "/analytics?view=week", "/analytics?view=month", "/analytics?view=year", "/analytics?view=custom", "/analytics/help", "/analytics/compare", "/analytics/reference", "/analytics/targets",
  "/admin/reader-benchmark", "/changes", "/chick-batches", "/day", "/day/enter", "/egg-stock", "/export", "/export/backup", "/feed-bag-stock", "/feed-formulas", "/feed-stock", "/flagged", "/flocks", "/flocks/batches",
  "/flocks/moulting", "/flocks/new", "/flocks/renumber", "/formulation", "/import", "/knowledge", "/medicines", "/medicines/booster", "/medicines/older", "/medicines/chicks", "/medicines/flocks", "/medicines/import", "/medicines/list", "/production",
  "/purchases", "/records", "/sales", "/sales/rates", "/sales/reprice", "/settings", "/settings/whatsapp", "/sheds", "/upload", "/upload/single"];
const DYNAMIC: [string, RegExp][] = [["/flocks", /^\/flocks\/[0-9a-f-]{36}$/], ["/knowledge", /^\/knowledge\/\d+$/], ["/medicines", /^\/medicines\/plan\/\d+$/], ["/medicines/older", /^\/medicines\/line\/\d+$/], ["/medicines/list", /^\/medicines\/list\/\d+$/], ["/sales", /^\/sales\/\d+$/]];

// in-page code as plain JavaScript text (the TypeScript runner adds helpers that do not exist inside the page)
const MEASURE = `(() => {
  const W = document.documentElement.clientWidth;
  // inside a folded section: laid out, never shown. V24: a fold inside a closed fold (a "Why?" inside a closed flock row) is hidden
  // too, its title included: only the title of a fold whose every closed parent shows it (it is in their own title) is seen
  const closed = (e) => { for (let d = e.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) { const t = d.querySelector(":scope > summary"); if (!t || !t.contains(e)) return true; } return false; };
  const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0 && !closed(e); };
  const contained = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { if (getComputedStyle(a).overflowX !== "visible") { const r = a.getBoundingClientRect(); return r.right <= W + 0.5; } } return false; };
  const out = [];
  for (const e of document.querySelectorAll("body *")) {
    if (!vis(e) || getComputedStyle(e).position === "fixed") continue;
    const r = e.getBoundingClientRect();
    if (r.right > W + 0.5 && r.left < W && !contained(e) && !out.some((o) => o.el.contains(e))) out.push({ el: e, d: e.tagName.toLowerCase() + "." + String(e.className || "").slice(0, 30) + " right=" + Math.round(r.right) + ' "' + (e.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 50) + '"' });
  }
  const bar = document.querySelector(".bottom-nav");
  const shown = bar && getComputedStyle(bar).display !== "none";
  const br = bar ? bar.getBoundingClientRect() : null;
  const badParent = [];
  for (let a = bar ? bar.parentElement : null; a; a = a.parentElement) {
    const s = getComputedStyle(a);
    if (s.transform !== "none" || s.filter !== "none" || (s.contain && s.contain !== "none") || (s.willChange && s.willChange !== "auto") || (a !== document.body && a !== document.documentElement && (s.overflowX !== "visible" || s.overflowY !== "visible"))) badParent.push(a.tagName.toLowerCase() + "." + a.className);
  }
  const items = bar ? [...bar.querySelectorAll("a")].map((a) => { const l = a.querySelector(".bn-label"); return { t: l.textContent || "", w: a.getBoundingClientRect().width, cut: l.scrollWidth > l.clientWidth + 0.5 }; }) : [];
  // a part hidden on purpose for screen readers (a table's header row in the card view: clipped to nothing) is never seen
  const clipped = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (s.position === "absolute" && (s.clip === "rect(0px, 0px, 0px, 0px)" || s.clipPath === "inset(50%)")) return true; } return false; };
  const kids = [...document.querySelectorAll("main *")].filter((e) => vis(e) && getComputedStyle(e).position !== "fixed" && !clipped(e));
  const lastBottom = kids.reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
  const smallFields = [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea")].filter((e) => vis(e) && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.tagName.toLowerCase() + "[" + (e.name || e.type) + "] " + getComputedStyle(e).fontSize);
  return {
    W, innerW: innerWidth, innerH: innerHeight, overflow: document.documentElement.scrollWidth - W, offenders: out.map((o) => o.d).slice(0, 4),
    bar: shown && br ? { bottom: br.bottom, width: br.width, top: br.top, parentIsBody: bar.parentElement === document.body } : null,
    badParent, items, lastBottom, atEnd: Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 2, smallFields,
    sw: [...document.querySelectorAll(".farm-switch button")].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), h: r.height, top: r.top, right: r.right, cut: e.scrollWidth > e.clientWidth + 0.5, on: e.getAttribute("aria-pressed") === "true" }; }),
    // V23 A3: how far down the page starts (the bottom of the farm strip, page scrolled to the top) and the page chips' row
    head: (() => { const e = document.querySelector(".farm-strip"); return e ? e.getBoundingClientRect().bottom + scrollY : null; })(),
    chips: (() => { const n = document.querySelector(".sub-nav"); if (!n) return null; const tops = [...n.querySelectorAll("a")].map((a) => Math.round(a.getBoundingClientRect().top)); return { rows: new Set(tops).size, scrolls: getComputedStyle(n).overflowX }; })(),
    sy: scrollY,
    strip: (() => { const e = document.querySelector(".farm-strip"); if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), top: r.top, h: r.height }; })(),
  };
})()`;
// V23: text on text, cut text, text out of its button / chip / cell (in-page code as plain JavaScript text)
const OVERLAP = `(() => {
  const TOL = 2;
  const closed = (e) => { for (let d = e.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) { const t = d.querySelector(":scope > summary"); if (!t || !t.contains(e)) return true; } return false; };
  const srOnly = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (s.position === "absolute" && (s.clip === "rect(0px, 0px, 0px, 0px)" || s.clipPath === "inset(50%)")) return true; } return false; };
  const hiddenEl = (e) => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") return true; } return false; };
  const opaque = (s) => s.backgroundColor && s.backgroundColor !== "transparent" && !/rgba\\([^)]*,\\s*0\\)$/.test(s.backgroundColor);
  // the layer a text is drawn in: a fixed bar, or a panel floating over the page with its own background (a menu); else the page
  const layerOf = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (s.position === "fixed" || (s.position === "absolute" && opaque(s) && a.getBoundingClientRect().width > 60)) return a; } return null; };
  const name = (e, t) => e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\\s+/)[0] : "") + ' "' + t.replace(/\\s+/g, " ").trim().slice(0, 34) + '"';
  const boxSel = "button, a.btn, .btn, [role=button], td, th, .chip, .badge, .farm-switch button, .pv-switch a";
  const rects = [];
  const cut = [];
  const outBox = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let id = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.nodeValue || "";
    if (!t.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest("script, style, noscript, template, select, option, title, svg")) continue;
    if (closed(el) || hiddenEl(el) || srOnly(el)) continue;
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize) || 16;
    const lh = cs.lineHeight === "normal" ? fs * 1.2 : parseFloat(cs.lineHeight) || fs * 1.2;
    const range = document.createRange();
    range.selectNodeContents(n);
    const layer = layerOf(el);
    id++;
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const h = Math.min(r.height, lh, fs);
      const cy = (r.top + r.bottom) / 2;
      const box = { id, el, t, layer, l: r.left, r: r.right, top: cy - h / 2, bot: cy + h / 2 };
      // only the part that can be seen: a list box that scrolls (or hides what does not fit) shows only what is inside it
      const seen = { ...box };
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const ar = a.getBoundingClientRect();
        if (s.overflowX !== "visible") { seen.l = Math.max(seen.l, ar.left); seen.r = Math.min(seen.r, ar.right); }
        if (s.overflowY !== "visible") { seen.top = Math.max(seen.top, ar.top); seen.bot = Math.min(seen.bot, ar.bottom); }
      }
      if (seen.r - seen.l > TOL && seen.bot - seen.top > TOL) rects.push(seen);
      // cut by a parent that hides what does not fit
      for (let a = el; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        const hx = s.overflowX === "hidden" || s.overflowX === "clip";
        const hy = s.overflowY === "hidden" || s.overflowY === "clip";
        const scrolls = /auto|scroll/.test(s.overflowX + " " + s.overflowY);
        if (hx || hy) {
          const ar = a.getBoundingClientRect();
          const bl = parseFloat(s.borderLeftWidth) || 0, br = parseFloat(s.borderRightWidth) || 0, bt = parseFloat(s.borderTopWidth) || 0, bb = parseFloat(s.borderBottomWidth) || 0;
          const ell = s.textOverflow === "ellipsis" || cs.textOverflow === "ellipsis" || s.webkitLineClamp && s.webkitLineClamp !== "none";
          const outX = hx && !ell && (r.left < ar.left + bl - TOL || r.right > ar.right - br + TOL);
          const outY = hy && !ell && (box.top < ar.top + bt - TOL || box.bot > ar.bottom - bb + TOL);
          if (outX || outY) { cut.push(name(el, t) + " cut by " + a.tagName.toLowerCase() + "." + String(a.className || "").split(" ")[0]); break; }
        }
        if (scrolls) break;
      }
      // out of its button, chip or table cell
      const owner = el.closest(boxSel);
      if (owner) {
        const or = owner.getBoundingClientRect();
        const os = getComputedStyle(owner);
        const ell = os.textOverflow === "ellipsis" || cs.textOverflow === "ellipsis";
        if (!ell && (r.left < or.left - TOL || r.right > or.right + TOL || box.top < or.top - TOL || box.bot > or.bottom + TOL)) outBox.push(name(el, t) + " runs out of its " + owner.tagName.toLowerCase());
      }
    }
  }
  rects.sort((a, b) => a.top - b.top);
  const over = [];
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i];
    for (let j = i + 1; j < rects.length && rects[j].top < a.bot - TOL; j++) {
      const b = rects[j];
      if (a.id === b.id || a.layer !== b.layer) continue;
      const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const h = Math.min(a.bot, b.bot) - Math.max(a.top, b.top);
      if (w > TOL && h > TOL && !a.el.contains(b.el) && !b.el.contains(a.el)) { // (text of an element and of its own child is not compared)
        over.push(name(a.el, a.t) + " × " + name(b.el, b.t) + " (" + Math.round(w) + "×" + Math.round(h) + "px at y " + Math.round(a.top + scrollY) + ")");
        if (over.length > 40) break;
      }
    }
    if (over.length > 40) break;
  }
  const uniq = (xs) => [...new Set(xs)];
  return { over: uniq(over), cut: uniq(cut), outBox: uniq(outBox), texts: rects.length };
})()`;
const SCROLL = (where: string) => `window.scrollTo(0, ${where === "top" ? "0" : where === "middle" ? "document.documentElement.scrollHeight / 2" : "document.documentElement.scrollHeight"})`;

const b = await pw[ENGINE].launch();
const check = async (p: any, label: string, w: number, choice: FarmChoice) => {
  const pos: any[] = [];
  for (const where of ["top", "middle", "end"]) {
    await p.evaluate(SCROLL(where));
    await p.waitForTimeout(120);
    pos.push(await p.evaluate(MEASURE));
  }
  const [t, , e] = pos;
  const problems: string[] = [];
  // V23: text on text / cut / out of its box, measured with the page at the top (nothing sticky has moved yet)
  if (process.env.OVERLAP !== "0") {
    await p.evaluate(SCROLL("top"));
    await p.waitForTimeout(80);
    const o = await p.evaluate(OVERLAP);
    if (o.over.length) problems.push(`TEXT ON TEXT (${o.over.length}): ${o.over.slice(0, 3).join(" ; ")}`);
    if (o.cut.length) problems.push(`TEXT CUT (${o.cut.length}): ${o.cut.slice(0, 3).join(" ; ")}`);
    if (o.outBox.length) problems.push(`TEXT OUT OF ITS BOX (${o.outBox.length}): ${o.outBox.slice(0, 3).join(" ; ")}`);
  }
  const text = Number(/text (\d+)%/.exec(label)?.[1] ?? 100);
  if (t.overflow > 0 || t.offenders.length) problems.push(`page ${t.overflow}px wider than the screen: ${t.offenders.join(" ; ")}`);
  if (t.innerW !== w) problems.push(`layout viewport widened to ${t.innerW}px`);
  if (!t.bar) problems.push("no bottom bar shown");
  else {
    const off = pos.filter((m) => !m.bar || Math.abs(m.bar.bottom - m.innerH) > 1);
    if (off.length) problems.push(`bar bottom ${pos.map((m) => (m.bar ? Math.round(m.bar.bottom) : "-")).join("/")} vs screen ${t.innerH}`);
    if (t.bar.width > w + 0.5) problems.push(`bar ${Math.round(t.bar.width)}px wide`);
    if (!t.bar.parentIsBody || t.badParent.length) problems.push(`bar inside ${t.badParent.join(", ") || "something other than <body>"}`);
    const narrow = t.items.filter((i: any) => i.w < 44 - 0.5);
    if (narrow.length) problems.push(`bar items under 44px: ${narrow.map((i: any) => `${i.t} ${Math.round(i.w)}`).join(", ")}`);
    // at the phone's normal text size every label shows in full; with bigger text a label may end in "…" (it never widens the bar)
    const cut = t.items.filter((i: any) => i.cut);
    if (cut.length && text === 100) problems.push(`labels cut: ${cut.map((i: any) => i.t).join(", ")}`);
    if (e.atEnd && e.lastBottom > e.bar.top + 1) problems.push(`the end of the page (${Math.round(e.lastBottom)}) is under the bar (top ${Math.round(e.bar.top)})`);
  }
  // V22: the farm switch and the farm's name
  if (t.sw.length !== 3) problems.push(`farm switch has ${t.sw.length} buttons (3 expected)`);
  else {
    const small = t.sw.filter((x: any) => x.h < 44 - 0.5 || x.cut || x.right > w + 0.5);
    if (small.length) problems.push(`farm switch buttons too small, cut or sticking out: ${small.map((x: any) => `${x.t} ${Math.round(x.h)}px${x.cut ? " cut" : ""}`).join(", ")}`);
    if (new Set(t.sw.map((x: any) => Math.round(x.top))).size !== 1) problems.push("farm switch buttons are not in one row");
    const on = t.sw.filter((x: any) => x.on).map((x: any) => x.t);
    if (on.length !== 1 || on[0] !== switchWords(choice)) problems.push(`farm switch shows "${on.join(", ")}" on, expected "${switchWords(choice)}"`);
  }
  const m = pos[1];
  if (!t.strip || !t.strip.t.startsWith(choice === "ALL" ? "Both farms" : FARMS[choice].short)) problems.push(`farm strip says "${t.strip?.t ?? "(none)"}"`);
  else if (m.strip && m.sy > t.strip.top + 1 && Math.abs(m.strip.top) > 1) problems.push(`farm strip not at the top after scrolling (top ${Math.round(m.strip.top)})`);
  // V23 A3: on a phone the top of the screen (farm buttons, page chips, farm strip) stays short, the chips in one row
  if (w < 900 && t.head != null && t.head > 140) problems.push(`the top bar is ${Math.round(t.head)} px tall on a phone (140 px at most)`);
  if (t.chips && t.chips.rows > 1) problems.push(`the page chips take ${t.chips.rows} rows (one row that scrolls sideways expected)`);
  if (t.smallFields.length) problems.push(`fields under 16px (iPhone zooms in when tapped): ${t.smallFields.slice(0, 3).join(", ")}`);
  ok(`${ENGINE} ${label}`, problems.length === 0, problems.join(" | "));
};

let pages = 0;
for (const choice of CHOICES) {
for (const w of WIDTHS) {
  for (const text of TEXT) {
    // phones: iPhone 13 at 360 / 390; 820 px: an iPad in portrait (the bottom bar shows below 900 px)
    const dev = w >= 700 ? pw.devices["iPad (gen 7)"] : pw.devices["iPhone 13"];
    const ctx = await b.newContext({ ...dev, viewport: { width: w, height: w >= 700 ? 1180 : dev.viewport.height } });
    await ctx.addCookies([{ name: FARM_COOKIE, value: choice, domain: new URL(BASE).hostname, path: "/" }]);
    const F = choice === "ALL" ? "Both" : choice;
    const p = await ctx.newPage();
    const errs: string[] = [];
    p.on("pageerror", (e: Error) => errs.push(e.message.slice(0, 100)));
    const open = async (path: string) => {
      const r = await p.goto(BASE + path, { waitUntil: "networkidle", timeout: 60000 });
      if (text !== 100) { await p.addStyleTag({ content: `html { font-size: ${(16 * text) / 100}px !important }` }); await p.waitForTimeout(150); }
      // V24: OPEN=1 opens every fold first (each "Why?", each flock row, Details), so what is inside is checked too
      if (OPEN) { await p.evaluate(`document.querySelectorAll("details").forEach((d) => { d.open = true; })`); await p.waitForTimeout(150); }
      return r?.status() ?? 0;
    };
    const list = ONLY ? [...ONLY] : [...STATIC];
    for (const [from, re] of ONLY ? [] : DYNAMIC) {
      await open(from);
      const hrefs: string[] = await p.evaluate(`[...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href") || "")`);
      const href = hrefs.find((h) => re.test(h.split("?")[0]));
      if (href) list.push(href);
    }
    for (const path of list) {
      errs.length = 0;
      const status = await open(path);
      pages++;
      if (status !== 200) { ok(`${ENGINE} ${F} ${w}px text ${text}% ${path}`, false, `status ${status}`); continue; }
      await check(p, `${F} ${w}px text ${text}% ${path}`, w, choice);
      if (errs.length) ok(`${ENGINE} ${F} ${w}px text ${text}% ${path}: no page errors`, false, errs.join(" | "));
    }
    if (ONLY) { await ctx.close(); continue; }
    // the Share / Download menu open, on the Analytics board
    await open("/analytics");
    const sum = p.locator("details.sh-menu > summary").first();
    // (Both shows the two farms' totals side by side, without the Share / Download menu)
    if (await sum.count()) { await sum.click(); await p.waitForTimeout(150); await check(p, `${F} ${w}px text ${text}% /analytics with Share / Download open`, w, choice); }
    // (a farm with no days yet has nothing to share: the page says so and has no menu)
    else if (choice !== BOTH && !/No days have been entered/.test(await p.innerText("main"))) ok(`${ENGINE} ${F} ${w}px /analytics has a Share / Download menu`, false);
    // Feed formulas: one card opened (ingredient table), then a second card tapped open too
    await open("/feed-formulas");
    const cards = p.locator("details.ff-card > summary");
    if ((await cards.count()) >= 2) { await cards.nth(0).click(); await cards.nth(1).click(); await p.waitForTimeout(150); await check(p, `${F} ${w}px text ${text}% /feed-formulas with two ingredient tables open`, w, choice); }
    await ctx.close();
  }
}
}
await b.close();
console.log(`${pages} page loads`);
process.exit(bad ? 1 : 0);
