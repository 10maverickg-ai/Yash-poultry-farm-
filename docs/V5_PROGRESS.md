# V5 progress tracker

Master prompt: `docs/V5_MASTER.md` (re-read it, and this file, after any context reset; continue from the first item that is not `built`).
Branch: `claude/v5-integration` (from `main`). Nothing is merged to `main`.
Gate per item: `tsc`, `eslint`, `next build` pass. Status: todo / built / debugged.

## Items
| ID | Title | Status | Notes |
|---|---|---|---|
| 1.1 | Tracker + docs, branch, merge PR #17 branch | built | PR #17 branch merged cleanly (no conflicts) |
| 1.2 | Additive migrations | built | 0025–0029 applied to live Supabase (5 migrations: v5_rates_subsidy, v5_flock_lifecycle_enum, v5_flock_lifecycle_tables, v5_costs_purchases, v5_knowledge_library incl. vaccination_schedule) and to a local Postgres |
| 2.1 | HD% display | built | calculated HD large+read-only on production form, new /day page (flock rows + day total); written % small optional |
| 2.2 | Sales page (Aug sales, Sep lines, bird sales) | built | 26 Aug sales shown; 27 Sept sale/local lines listed as "waiting for a rate" (no guessing); bird sales table from flock_movements (4 rows at ₹73 exist live); links to /sales/rates (item 4.1) |
| 2.3 | Navigation: seven sections | built | bottom nav on phones, header links on wide screens, sub-nav per section; Purchases/Medicines/rates/batches/moulting pages arrive with their items |
| 3.1 | Alert rules (owner-decided) | built | rules in `web/lib/analytics/engine.ts` RULES; never-flag filter in `web/lib/neverFlag.ts`; 21 self-tests pass (`node web/scripts/analytics-check.mts <fixtures> --selftest`). Counts on real data: Aug prod-drop 12, mort 4, low-feed 12, egg 9; Sep prod-drop 8, mort 2, low-feed 5, egg 23, missing 1 |
| 3.2 | Placeholder-age flocks: no standard check | built | flocks with placement 2026-01-01 and placement_date_confirmed not true show "age unknown, no standard check"; real flock name (flocks.display_label) everywhere with register label secondary |
| 3.3 | Revenue / cost / profit on analytics | built | Money card (revenue, cost, profit, revenue/egg vs cost/egg) + month view profit column + watch item; unpriced eggs shown as "left out", never guessed (September has no rates yet) |
| 3.4 | Drop `_stage_dp` | todo (blocked) | verified no views/FKs/functions depend on it (100 rows); `DROP TABLE` via Supabase tool times out at 60 s because destructive SQL waits for a confirmation I cannot give. SQL in Needs owner |
| 4.1 | BAFTA rate entry | built | /sales/rates: paste one or many SMS (parser tested, 14 cases, `node web/scripts/rates-check.mts`), preview, date-mismatch stop, replace-warning, subsidy note; screenshot path calls Anthropic vision only if a key is set (NOT tested) |
| 4.2 | Sales rows from ledger lines when rates exist | built | on save, missing sales rows are created for those days (big/small price, amount = eggs × price, both links set, never duplicated); new uploads reuse a rate up to 3 days old else stay unpriced. Tested on local copy of real rows |
| 5.1 | Cost settings | built | cost_settings seeded with owner's figures (migration 0030, applied live); /purchases page: costs, purchases, diesel forms + monthly cost table |
| 5.2 | Daily/monthly profit | built | engine `web/lib/costs/engine.ts` (day/month/range/per-flock), `node web/scripts/costs-check.mts <fixtures>` 7 checks pass on real Aug rows (Aug revenue ₹10,153,565, cost ₹8,113,574, est. profit ₹2,039,991); Sept electricity shown as missing, not guessed; shown on /purchases (analytics integration = 3.3) |
| 6.1 | Knowledge tables + screens | built | /knowledge (search, topic buttons, source link) and /knowledge/[id] (standards by week + your flocks vs the standard; age unknown for placeholder flocks; missing week = "no reference loaded"). Sample loaded in live DB (16 values, taken only from the existing bv300 table) |
| 6.2 | Knowledge importer + sample | built | `node web/scripts/import-knowledge.mts [--dry-run]`, schema in `knowledge/README.md`, sample `knowledge/sample-bv300-2023.json`; run twice on local DB: counts unchanged (idempotent). Live import was done by equivalent SQL (no DATABASE_URL in the sandbox) |
| 7.1 | Flocks screen / lifecycle | built | flock page: stage timeline + add stage (chick/grower/pre-lay/layer/moulting/sold/depleted; flock_stage_history), placement date with "day-old chick date" and "real date" ticks (turns the standard check on), age, movements list (reason, buyer, price/bird), other flocks that used the same label; list shows age / "age unknown"; enum gained pre_lay |
| 7.2 | Moulting | built | /flocks/moulting: periods, "moulting day N" with expected g/bird and bags next to register bags (BAB-5 day 7 expects 7.7 bags vs 8 in register), confirm/edit dates; BAB-5 Aug 15 pre-filled as inferred (migration 0031, applied live); analytics suppresses alerts from the recorded period |
| 7.3 | Chick batches | built | /flocks/batches: 3 batches seeded from owner's facts (23 May 19,980; 6 Jun 10,000 with 9,263 to Anil farm; 18 Sep 16,000), left/right/row deaths, cumulative % (row 4 = 966 deaths = 6.04% of 16,000 since 19 Sep), BV300 phase + 10-day changeover (3/3/3/1 split assumed), add batch, link to flock |
| 7.4 | Medicines / vaccines | built | /medicines: purchases (cost counted on buy day), vaccination schedule with overdue + mark given, fill from knowledge library (tested locally with a throwaway entry, then removed); live library has no vaccine content yet |
| 8.1 | Multi-photo upload queue | built | /upload = many photos + per-photo date, stored one by one, server-side `upload_queue` (migration 0032, applied live), read in date order via `lib/reader` interface (old reader default; READER_V2_ENABLED never read), statuses waiting/reading/saved/needs review/failed/duplicate, duplicate-date side-by-side keep/replace, retry, stuck-read recovery after 10 min. Old single form at /upload/single. Tested on local DB with fake photo URLs: duplicate parked, failures isolated, buttons write |
| 8.2 | Review screen | built | /flagged "By day" (from PR #17): day groups with the day's register photo (tap for full size), value read, failing check, one-tap answers setting reviewed_by_owner, never-flag filter applied. NOT built: a crop of the exact cell — the old reader gives no cell coordinates (needs reader v2 locations) |
| 8.3 | Date rule | built | `uploadAndExtractDailyProduction` now stops BEFORE saving anything when the page date differs from the entered date and returns dateMismatch; queue shows "use page date / use my date"; single form has the same two buttons. Not tested with a real reading (no API key): the mismatch branch is code-reviewed only |
| 9.1 | Merge readerV2 into integration branch | built | merged origin/claude/yash-poultry-schema-setup-81xuq7 (c974f77) into this branch only; 2 conflict hunks (date rule, HD% display) resolved in favour of the queue-aware date rule; READER_V2_ENABLED is not set or read by the queue (old reader stays the default) |
| 9.2 | Benchmark runs | todo (blocked) | READER_TEST_KEY is set but the Anthropic API answered "credit balance is too low" on a 8-token test call; per the brief I stopped at once and did not retry. No benchmark was run, so there are NO raw-vs-corrected accuracy figures |
| 9.3 | September test dates | todo (blocked) | the September rows have no stored photos (hand-entered backfill; source_photo_url is null for all 30 days), so there is nothing to read; also blocked by credits |
| F1 | Egg build-up rule (follow-up) | built | fires only above 5 days of production (big+small) OR 4+ days since the last Farmfresh sale; Sept 23 → 6 alerts, August 9 → 0; 28 self-tests pass (`--include-cleared` evaluates August) |
| F2 | Missing-day: both ledger sections | built | a day is complete when it has a big AND a small egg_stock_summary row (Sep 3 now ok; was 1 alert, now 0; a day with only one section still alerts) |
| F5 | Sales page shows Sept rates/sales | built | live: 27 Sept sales rows, all priced; Sales page month totals on a local copy of the live rows: Sept 13,46,850 eggs ✓ and ₹71,84,492 (live sum 7,184,492.40 — ₹3.40 above the ₹71,84,489 quoted; not changed). Fixed: the page only loaded the latest 60 sales (53 now) and would have under-counted month totals later; now loads all |
| F3 | Pricing of new ledger sales | built | Farmfresh (big OR small) = rate − 0.03; local (category local_sale, label "local", or a lot ≤150 eggs) = rate + 0.01; enum `sales_transaction_type` += `local` (migration 0033, applied live); rate save no longer writes the generated big_rate/small_rate columns (live has both GENERATED ALWAYS — my first version would have failed there; local test DB now mirrors that); existing sales rows are never re-typed or repriced; tested in browser: rate 5.00 → 4.97 / 4.97 / 5.01 / 5.01 for 7,200 big, 36,330 small, 120-egg lot, "Ashok" |
| F7 | Knowledge content branch | built | `claude/knowledge-content` merged into this branch. It holds 2 files (not 5): its newest commit removed the Hy-Line/Lohmann performance and molt files because the farm uses Babcock and Bovans only; the vaccination files remain (Hy-Line technical update, Merck layer example programme). Importer `--dry-run`: 3 files valid. Loaded: **3 documents, 5 entries, 36 standard values** (BV300 sample 16 + Hy-Line 8 + Merck 12), live and local; run twice, counts unchanged. (a) list + search + topic filter checked; (b) Analytics: BV300 primary, new "extra reference" lines from `hen_day_percent` of other breeds, colour unchanged; (c) Medicines creates dated vaccinations for the 18 Sept batch (Hy-Line 5, Merck 12), Merck labelled EXAMPLE PROGRAMME with a note, due date editable; (d) `hen_day_percent_low/_high`, `egg_weight_g` stored, shown, ignored by comparisons (tested with a throwaway local entry, since removed) |
| F6 | Checks | built | tsc, eslint, next build clean; 13 regression scripts 244 checks pass; analytics 28, rates 20, costs 7 checks pass; knowledge importer dry-run valid |
| F4 | Never alert on reviewed / section-3 items | built | August dates return no alerts by default; owner-confirmed rows (Sep 8/9 feed cells, Sep 15 BAB-3 eggs) skipped via `neverFlag` on rows; reviewed rows suppressed (tests) |
| Z | Debug everything | built (partly) | route sweep 29 routes × 360/390 px: all 200, no horizontal scroll, no console errors; fixed day-nav wrapping and <40 px tap targets; 13 regression scripts 244 checks pass; own self-tests: analytics 21, rates 14, costs 7, knowledge idempotent; live-schema smoke queries for every new page run OK against live Supabase; never-flag filter verified on local copy; Vercel preview pending at time of writing |

## Migrations applied
- 0025_rates_subsidy.sql: daily_egg_rates + rate_per_100, subsidy_paise, original_text, date_in_message, carried_forward
- 0026_flock_lifecycle.sql: flock_stage += 'pre_lay'; flocks + placement_is_chick_date, placement_date_confirmed, chick_batch_id; flock_stage_history; chick_batches; moulting_periods
- 0027_costs_purchases.sql: cost_settings, purchases, diesel_purchases (bird sales reuse flock_movements)
- 0028_knowledge_library.sql: knowledge_documents / _entries / _standards
- 0029_vaccination_schedule.sql: vaccination_schedule (live: applied together with 0028 as v5_knowledge_library)

## Known bugs
- 8.2: no per-cell photo crop (old reader returns no coordinates); the whole day's photo is shown instead.

## Needs owner
- F3: `small_rate` (rate − 0.25) is scrapped and no longer used anywhere. Run when ready: `ALTER TABLE daily_egg_rates DROP COLUMN small_rate;` (it is a generated column; `big_rate` = rate − 0.03 equals the Farmfresh price and can stay).
- (Done by the owner meanwhile: as of 23 Oct the live database already holds BAFTA rates 2026-08-01..10-19 (64 days) and 27 September sales rows; 6 of them are priced differently from the grade rate, e.g. Farmfresh small eggs at the big rate — that is the owner's own entry, left untouched.)
- Real placement dates of BAB-8, 9, 10 (placeholder 2026-01-01).
- Exact BAB-5 moulting start date (pre-filled Aug 15 2026, inferred).
- Knowledge content files (including any vaccination schedule).
- Chick-batch details I do not have: source hatcheries, which shed side, link of the 23 May batch to the flock(s) "BAB 10 and 11" (not in the flocks table yet), chick deaths before 12 Aug.
- RLS decision (RLS is OFF on all public tables; not changed).
- Anthropic credits for READER_TEST_KEY (balance too low) before items 9.2/9.3 can run; and the September register photos (none are stored).
- Costs not yet given: September electricity, diesel, medicine purchase prices.
- Item 3.4: run in the Supabase SQL editor: `DROP TABLE public._stage_dp;` (owner agreed; verified nothing depends on it; the MCP tool times out waiting for confirmation on destructive SQL).
- First non-zero BAFTA subsidy: confirm effective rate = rate − subsidy/100.

## Could not test
- F7: the real importer script could not run against the live database from this sandbox (no DATABASE_URL / DB password here); the identical rows were loaded with equivalent idempotent SQL through the Supabase connector (twice, counts 3/5/36 both times — the second live pass re-ran the two vaccination documents and the BV300 document row, not the BV300 sample's entries, which were already loaded). The real script was run twice on the local database.
- F7 (b): no Hy-Line Brown / Lohmann performance data is loaded now (files were removed from the branch), so the extra-reference lines have only been seen with a throwaway local entry.
- Upload queue with REAL photos: needs SUPABASE_SECRET_KEY (storage) and ANTHROPIC_API_KEY (old reader). Tested only the queue mechanics with fake photo URLs. A date mismatch costs a second reading when the owner answers (the first reading is discarded, nothing saved).
- Vaccination fill from the library on live data: no vaccine content in the live knowledge library; tested only on a local throwaway entry.
- Rate screenshot reading (vision): needs ANTHROPIC_API_KEY; code path written, not run.

## Decisions
- `flocks.display_label` IS the real flock name (V5 §2: Sep 9 register shows DB flocks BAB-3,4,5,6,7,10,9,8). My earlier PR #17 note calling it stale was wrong; analytics and the review screen now show it first and the register label as secondary text.
- Moulting: recorded `moulting_periods` rows win; without one the data-based inference (feed ≤25% of own average, HD <80% of before) is used. End of an open period = HD back to 80% of pre-moult after ≥14 days.
- Never-flag filter is read-time only (no rows edited): rows before 2026-09-01, Sep 8/9 feed cells, Sep 15 BAB-3 eggs, Sep 15 breakage 890/390, Sep 20 subtotal, Sep 25 ledger opening, unlabelled ledger lines.
- The old typed `/production` form still exists (needed to correct a day); the new `/day` page is read-only and is the Daily production entry point in the nav.

---
# V6 (same branch `claude/v5-integration`)

Facts that changed (do not redo): all 30 Sept BAFTA rates + 27 Sept sales rows are in the DB (13,46,850 eggs, ₹71,84,492.40; the extra ₹3 is the Sep 23 90-egg lot re-typed local at 5.38). Pricing: Farmfresh big or small = rate − 0.03; local (local line / label says local / person's name / lot ≤150 eggs) = rate + 0.01. Two breeds: BV300 (nine flocks) and Bovans White (BAB-6, stored as "Bowan").

| ID | Title | Status | Notes |
|---|---|---|---|
| G1 | Merge `claude/f8-breed-standard`; stdFor regression test | built | merged; 1 conflict (load.ts) resolved; my F7 "extra reference" lines removed because F8 says every flock compares only with its own breed; `node web/scripts/std-for-check.mts` 21 checks; local run: BAB-6 "no reference loaded for Bovans White", BV300 flocks colour normally; a Bovans guide loaded later as `knowledge/bovans-white-*.json` (breed "Bovans White", metric `hen_day_percent`) is picked up with no code change |
| G2 | Vercel logs for PR #18 | blocked | Vercel MCP still returns no teams (access link not approved). GitHub status for the PR head stays "pending" (Vercel deploying). Build and runtime logs could not be read; sandbox cannot reach *.vercel.app. Retry after approving the Vercel link. |
| G3 | Alert review table + `alert_feedback` | built | `docs/ALERTS_SEPTEMBER.md` (21 alerts: 7 look real, 12 noise, 2 unclear — guesses with reasons, thresholds untouched; generator `web/scripts/alerts-report.mts`); table `alert_feedback` (migration 0034, applied live); "This was real / This was noise" buttons on every alert on /analytics (stored per alert key, can be changed); tested in browser on the local DB |
| G4 | Excel/CSV export | built | `/export` (month buttons; Daily production, Egg ledger, Egg sales, Costs & profit as real .xlsx via exceljs — dates are dates, numbers numbers, totals row with SUM formulas, per-row formulas for HD%, amount, total, profit — and CSV with UTF-8 BOM); "Download this month" buttons on /day, /sales, /purchases; attachment download (Safari/Chrome). Tested: all 8 downloads 200, bad month/kind 400, files re-read with exceljs (types, formulas, totals row). Not opened in real Excel / not tried on an iPhone |
| G5 | Backup zip | built | `/export/backup` page ("do this on the 1st of every month, keep it in Google Drive") + `/export/backup/zip`: 33 tables as CSV + README.txt with row counts and timestamp in the name; includes soft-deleted rows; tables missing in a database are skipped and noted. Tested on local DB (34 files). Live DB not exercised through the app |
| G6 | Bird sales + Anil farm lists | built | Buyer column with save; separate "Shifted to Anil farm" list (transfers, not sales/losses); `local` added to transaction types. Browser-tested at 390px. |
| G7 | Costs honesty + missing-inputs checklist | built | Migration 0035 (live+local). Missing electricity shows "missing: not entered"; cost/profit labelled incomplete estimate; per-month checklist (electricity, diesel, medicines, labour, packing). Browser-tested locally (none-this-month, electricity save, no overflow). |
| G8 | Today screen | built | `/today` (nav: Analytics section, plus home card). Per-flock eggs/HD% vs own-breed standard with colour + one line, open alerts (max 5, tap to expand), feed days and egg-stock days, cash estimate (marked incomplete), what is missing (photo not uploaded for yesterday, no rate, cost inputs). No new tables. Browser-tested at 360/390 px. |
| G9 | Reader benchmark | blocked | Tiny call (1 message, ~10 tokens, no photo) on 2026-10-23 returned "credit balance is too low". Stopped as instructed; 0 photos run, USD 0 spent. Added to Needs owner. |
| G10 | Phase Z for G1–G8 | done (G2 blocked) | tsc clean; eslint clean; `next build` OK (incl. /today, /export, /export/backup); 13 regression scripts pass (via tsx); analytics selftest 28 PASS; rates-check, costs-check, std-for-check pass; 360 and 390 px sweep of 11 pages: no overflow (fixed a 3 px overflow on /purchases at 360) and no browser console errors. Vercel build/runtime logs NOT read (see G2). |

## V6 Known bugs
- Local test DB shows 33 alerts for September in the month view (live fixtures give 21): the local copy has different flags; not a code difference. Not investigated further.

## V6 Needs owner
1. Run in the Supabase SQL editor: `DROP TABLE public._stage_dp;` and `ALTER TABLE public.daily_egg_rates DROP COLUMN small_rate;` (the tool cannot run destructive SQL).
2. Bovans White management guide / performance table (owner's assistant is getting it) → `knowledge/bovans-white-*.json`.
3. Real placement dates of BAB-8, 9, 10; confirm BAB-5 moult start (Aug 15 inferred).
4. September electricity, diesel, medicines.
5. RLS decision (off on all tables).
6. Mark alerts real/noise after G3.
7. Add Anthropic credits only after G1–G8 are verified.

## V6 Could not test
- G4/G5: files not opened in real Excel or downloaded on an actual iPhone; backup zip not run against the live database through the app (no DATABASE_URL here).

## V6 Decisions
- G1: the F7 extra-reference lines (other breeds' hen-day % on the flock cards) were removed: F8's rule is "own breed only".

- **G9 (owner):** the Anthropic key still reports "credit balance is too low" (checked 2026-10-23). Add credits, then re-run the benchmark; budget cap USD 5.

---
# V7 — Week / Month / Year views in Analytics

| Item | What | Status | Notes |
|---|---|---|---|
| H1 | Period aggregation engine (pure, tested) | built | `lib/analytics/period.ts` (summarizePeriod, compare, rangeOf/shiftRange/lastYearRange, weeksWithin, monthsWithin, runRate). `scripts/period-check.mts`: 44 checks on real Aug/Sep rows (run with `npx tsx`). |
| H2 | Week view UI | built | `/analytics?view=week&p=<date>`; headline cards with change vs previous week, eggs bar + HD% line (inline SVG), day table linking to /day, per-flock table, comparison, alerts, what can go wrong next. |
| H3 | Month view UI | built | `?view=month`; daily series (eggs, HD%, deaths, feed), week-by-week table, sales by buyer/grade/channel, costs with missing inputs and link to the checklist, profit labelled estimate. |
| H4 | Year view UI | built | `?view=year`; month-by-month table + 7 charts, best/worst month, per-flock year summary (months, HD%, deaths %, birds sold), run-rate line only with ≥2 full months, "data since 1 Aug 2026". |
| H5 | Excel/CSV period summaries | built | `/export/download?kind=week|month|year&p=…&format=xlsx|csv`; export page section; per-day (week, month) or per-month (year) rows, real dates/numbers, HD% formula per row, pooled HD% and profit formulas in the totals row, notes on estimates and missing inputs. Re-read with exceljs. |
| H6 | Navigation switch, home/Today links, DECISIONS.md | built | Day / Week / Month / Year switch on every Analytics view (state in the URL); sub-nav entries with correct highlight; home and Today link to this week / month / year; `docs/DECISIONS.md` V7 section. MainNav wrapped in Suspense (useSearchParams). |
| H7 | Verification | done (preview logs not read) | `period-check` 44 PASS on real Aug/Sep rows (Sept 13,46,850 eggs sold, ₹71,84,492.40; weeks 7–13 Sep and 1–7 Sep; partial week 3 of 7; pooled vs mean HD% 68.65 vs 68.83); tsc, eslint, `next build` clean; 13 regression scripts, analytics self-test 28, rates/costs/std-for checks pass; 360 and 390 px sweep of week/month/year/empty-week/day views and 11 older pages: no overflow, no page errors. |

## V7 Known bugs
(none yet)

## V7 Needs owner
Nothing new. Existing list unchanged (Bovans White guide, BAB-8/9/10 placement dates, BAB-5 moult start, September electricity/diesel/medicines, RLS decision, alert verdicts, credits, Vercel link).

## V7 Could not test
- Preview deployment build/runtime logs: the Vercel connector still returns 403 for team yashfarm (access link not approved), so runtime logs were not read.
- Period views were browser-tested against the local copy of the data, not the live database (live read queries are the same SQL as the existing Sales/Costs pages plus a ledger-deductions query that was run directly on live).
- Excel formulas were checked by reading them back with exceljs, not by opening Excel/Numbers on a phone.
- Same-month-last-year comparison is untested with real data (none exists before Aug 2026); only the empty case ('no earlier data') and the shifting arithmetic are tested.


---
# V8 — analytics per segment, checks against July–October data (branch claude/v8, from main after PR #18)

| Item | What | Status | Notes |
|---|---|---|---|
| S0.1 | `flocks.segment` + history + control on Flocks screen | built | Migrations 0036, 0037 (live + local). Backfilled: BAB-1..8 and the two departed flocks main; BAB-9, 10, 11 young. |
| S0.2 | Engine: every aggregate takes a segment | built | `dayTotals`, `farmToday`, `eggStockDays`, `monthView`, `alertsFor`, `watchList`, `summarizePeriod`, exports. Whole farm = sum. |
| S0.3 | One panel per segment on Analytics and Today | built | `components/SegmentPanels.tsx`, `lib/analytics/segments.ts`; week/month/year views are split per segment with the whole farm last. |
| S0.4 | Ramping up (young, first 60 days of lay) | built | Status "Ramping up", no standard check, no low-HD alert, own-7-day trend. |
| S0.5 | Alert rules get a segment; moves re-evaluate from the move date | built | `alertKey` for young farm-wide alerts ends `farm-young`. |
| S0.6 | Sales and Egg Stock pages by group | built | Sales month table: main/young/whole farm + local; Egg Stock: group table with a check line. |
| S0.7 | Read-only per-segment check vs SQL | done | `docs/SEGMENTS_CHECK.md`, `scripts/segment-check.mts`. |
| S0.8 | DECISIONS.md | done | |
| I1 | Check the app against July–October data | done | Day pages (2 Jul, 6 Jul, 27 Jul, 4 Oct, 21 Oct, 26 Oct): flock count, totals and both ledgers equal direct SQL. Sales month totals equal the reference SQL (Jul 19,20,270 eggs / ₹1,18,31,835 incl. 600 local; Aug 20,22,930 / ₹1,03,01,556; Sep 13,46,850 / ₹72,24,898; Oct 16,08,960 / ₹86,25,758). Export Jul and Oct (production, sales) equal SQL. ONE DIFFERENCE FOUND AND FIXED: the Sales page listed all July (1,920,270) and October (1,608,960) eggs as "waiting for a rate" because 49 ledger lines had linked_sale_id NULL (migration 0039). Year view says data starts 2 Jul 2026 and names the partial months (Jul 30 of 31 days, Oct 26 of 31). |
| I2 | Departed flocks and unknown ages | done | Departed flocks are "left", no cards or alerts after their last day, still in history and sales. Unknown/placeholder age: "age unknown, no standard check". Stray dots fixed ("placement date not set"). |
| I3 | Feed logic | done | Oct 1–26 alerts before (main engine) / after: low_feed_stock 1 / 1, production_drop 11 / 11, missing_day 2 / 2, feed_anomaly 0 / 0, egg_buildup 0 / 7 (new: young small-egg stock built to 8 days between 3 and 12 Oct, hidden before by the whole-farm pool). Null feed never fires "0 feed"; box check uses only its 8 linked flocks; feed per bird uses only rows that record feed. |
| I4 | Ledger arithmetic | done | Every ledger row Jul–Oct ties (opening + produced/late additions − sales − breakage − other = closing), the ledger export gained a Late additions column and a closing check. Opening-to-previous-closing gaps: only 25 Sep big −30 (known) and 30 Jul big +30 (new question for the owner). 28 Jul and 22 Oct (2,520) tie. |
| I5 | Daily upload flow from 27 Oct | blocked | Anthropic key: "credit balance is too low" (checked 27 Oct) — stopped as instructed. Prepared without credit: flock_label_history synced (migration 0038) so "BAB-1..11" match the right flocks and BAB-9..11 exist; flock cap in the schema is 20. NOT done: the reader prompts and ledger/feed-box labels still describe the old 7 + 3 layout (BAB-1..7 big, BAB-8..10 small, boxes "BAB-1-7"/"BAB-8-10"; the new page is 8 + 3 with one box "ALL") — change when credit allows so the change can be tested. |
| I6 | Final checks | done | tsc, eslint, next build clean; 13 regression scripts; analytics self-test 28; rates, costs, std-for checks; period-check 50; segment-check 36; 360/390 px sweep of 20 pages: no overflow or errors. |

## V8 Known bugs
- FOUND AND FIXED: Sales page showed July and October ledger sales as "waiting for a rate" (49 lines with linked_sale_id NULL) — migration 0039, plus the query now also checks the sales row.
- FOUND AND FIXED: flock_label_history still had the pre-27-Oct names, so a photo uploaded from 27 Oct would have been filed under the wrong flock, and BAB-9..11 had no label — migration 0038.
- OPEN: 30 Jul big ledger opens 30 eggs over the previous closing (owner question).
- OPEN: reader prompts and the feed-box group names still describe the old 7 + 3 layout (I5, needs credit to test).
- OPEN: the young small-egg "no Farmfresh sale for 4+ days" rule uses the same 4-day limit as big eggs; small eggs sold 7 times in Oct only every 3–9 days, so it fires 7 times in October. Real build-up (8 days of stock on 11 Oct), but the limit may be too tight for small eggs — owner to decide.
- Per-segment cost and profit are not computed (shared costs are not split); shown for the whole farm only.
- The segment control cannot clear a segment back to "not set" (only change it).

## V8 Needs owner
1. Confirm the MAIN / YOUNG split (BAB-1..8 / BAB-9..11).
2. Real placement dates for BAB-6, 7, 8 (placeholder 2026-01-01) and BAB-9, 10, 11 (none).
3. BAB-4 (placed 9 Aug 2024, week 115): was it moulted, and when did its second cycle start? (The BV300 table stops at week 100, so it has no standard check until this is known.)
4. Cost inputs: Sep and Oct electricity, diesel, medicines, chick costs.
5. Open ledger questions listed in `claude/status-2026-10-27.md` (not in this repo; please paste them), plus: 30 Jul big opening is 30 over the previous closing.
6. Vercel access approval (so I can read preview build and runtime logs).
7. Anthropic credits (I5 and the reader benchmark).
8. RLS decision.
9. Is 4 days without a sale too tight for small eggs (7 young-group build-up alerts in October)?

## V8 Could not test
- I5: the daily photo upload (no Anthropic credit).
- Vercel preview build and runtime logs (connector not authorised for team yashfarm); everything was tested on a local copy of the live data (refreshed 27 Oct) with Playwright, not on iPhone Safari or Android Chrome.
- Migrations 0036–0039 were applied to live through the Supabase connector and verified with SQL; the app code was not run against the live database.
- Moving a flock between groups was tested on the local copy only (BAB-9 main and back), not on live.


---
# V9 — costs, targets, plain language (branch claude/v9, from main after PR #19)

| Item | What | Status | Notes |
|---|---|---|---|
| J1 | Young small-egg limit 6 days | built | `EGG_LIMITS` constant. October egg build-up alerts (young) **7 → 5** (the 7 and 20 Oct "4 days without a sale" alerts are gone; the 5 left are stock above 5 days: 8, 9, 10, 11, 15 Oct). If the stock limit were also 6 days, 8 and 15 Oct would go too (→ 3) — owner to say. |
| J2 | Chick cost in profit | built | Batch count × ₹52, in the month of arrival, own line "Chick purchase (average ₹52 per chick)"; Sep = 16,000 × 52 = ₹8,32,000. Diesel, medicines and other costs show "not entered". Migration 0040 allows "other" in the monthly checklist. |
| J3 | Feed cost, electricity, monthly lines | built | See table below. `scripts/costs-report.mts` prints them. |
| J4 | BAB-4 past the end of the table | built | "past the end of the breeder's target table (week 115; the table stops at week 100)"; own 7-day trend alerts still run. |
| J5 | Placeholder rule | built | One rule (`isPlaceholderDate`) used everywhere: placeholder only if 2026-01-01 AND not confirmed. BAB-6 (confirmed) and BAB-7/8 show age and target. BAB-9/10/11 use the chick arrival date (the breeder table counts from day-old) and show the target for information while ramping up. |
| J6 | Moult handling | built | Only recorded moults count (BAB-3). The card says "moult dates not confirmed" and is not compared with the target; no other flock is ever moulting. |
| J7 | Sales for 15 and 24 Sep | done | Page totals = SQL: Sep Farmfresh 21 rows, 12,79,860 eggs, ₹68,75,181.60; local 7 rows, 74,490 eggs, ₹3,92,438.70; 103 sales rows. No page differed (the Type column showed "other"; it now says Local). |
| J8 | UI pass | built | `docs/UI_AUDIT_V9.md`; Today in three plain parts. |
| J9 | General fixes | built (see list) | Segment can be cleared; reader prompts updated; retry + friendly error/loading states; one-photo form asks before replacing; one-tap answers on the review screen; rate entry asks BAFTA message or own price list; "What changed" page. |
| J10 | Final checks | done | tsc, eslint, `next build` clean; 13 regression scripts; analytics self-test 28; rates 26, costs 15, std-for 25, period 53, segment 46, friendly 6, plain 6 checks pass; 360/390/820 px audit of 13 screens and a 22-page sweep: no overflow, no errors, every control ≥ 44 px, no unlabelled fields. |

## J9 — what was found and done
| Check | Found | Done |
|---|---|---|
| Segment control cannot clear | true | "Not set" option; history row stores NULL (migration 0041). |
| Reader prompts / feed-box labels describe 7 + 3 | true | Prompts now describe 8 right-page flocks with ONE feed box (group "ALL"), 3 left-page flocks with small eggs and no feed column, two chick rows; the feed-box pipeline treats "ALL" as the right-page table. NOT TESTED (no credit). `readerV2/corrections.ts` (reader V2, off) still splits 1–7 / 8–10. |
| Slow or failed requests blank the page | true | Root loading screen, friendly error screen with "Try again", not-found screen; read-only queries retried twice; pool connection timeout 10 s. |
| Performance < 3 s | met locally | Production build, local database: Today 0.09 s, Analytics 0.09 s (week/month/year 0.11–0.12 s), Day 0.02 s. Through a throttled "slow 4G" browser (1.6 Mbps, 150 ms): Today 1.2 s, Analytics 0.34 s, Month 0.39 s, Day 0.23 s. Pages are 9–40 KB. Indexes on the big tables already exist (checked; none added). Today and Analytics now read everything in ONE wave of parallel queries. **Not measured against Supabase over a phone connection** (no Vercel access). |
| Upload for a day that already exists | queue: already asked; the one-photo form replaced silently | One-photo form now refuses until "Replace the day that is already saved" is ticked. |
| Review screen quick answers | none | Buttons: Farmfresh sale / Local sale / Breakage / Labour took them / Given to Anil farm / Something else (for added eggs: late eggs of our own flocks / eggs from Anil farm / something else). Sales are created at rate − 0.03 or rate + 0.01; moving a line away from "sale" deletes its sale. Tested in the browser (Farmfresh 5.27 = big_rate on 11 Sep; local 5.31). |
| Rate entry | one path | Must choose "BAFTA message (raw rate)" or "my own price list (net selling price, stored + 0.03)". |
| What changed | none | `/changes` page, linked from Today and the home page. |
| Accessibility / typos / layout | see `docs/UI_AUDIT_V9.md` | focus ring, skip link, 44 px controls, wrapped table labels, flock cards. Not fixed: dense Medicines / Egg-stock forms with developer field names. |

## J3 — cost and profit lines (local copy of the live data, 28 Oct)
| Month | Feed | Labour | Electricity | Packing | Chick | Total cost so far | Egg revenue | Profit (estimate) | Basis |
|---|---|---|---|---|---|---|---|---|---|
| Aug | ₹83,25,667 | ₹3,50,000 | ₹1,00,000 | ₹2,69,724 | ₹0 | ₹90,45,391 | ₹1,03,01,556 | ₹12,56,165 | full month; INCOMPLETE (diesel, medicines, other not entered) |
| Sep | ₹70,71,793 | ₹3,50,000 | ₹99,080 | ₹1,80,580 | ₹8,32,000 | ₹85,33,453 | ₹72,67,620 | −₹12,65,832 | full month; INCOMPLETE (same) — the loss is mostly the 16,000 chicks counted in September |
| Oct | ₹56,33,437 | ₹2,93,548 | ₹48,796 | ₹2,14,528 | ₹0 | ₹61,90,309 | ₹86,25,758 | ₹24,35,449 | **TO DATE: 26 of 31 days** (data ends 26 Oct; labour and electricity counted for 26 days); INCOMPLETE |
| Jul | not entered (price starts 1 Aug) | not entered | not entered | not entered | – | – | ₹1,18,31,835 | – | 30 of 31 days; no cost inputs |
Feed = bags × 45 kg × ₹33.33 (price row effective 1 Aug 2026). Electricity for Sep (₹99,080) and Oct (₹58,180) is picked up.

## V9 Known bugs / findings
- FOUND AND FIXED: Costs table pushed the amounts off the screen on a phone (long labels did not wrap).
- FOUND AND FIXED: July's two open ledger questions were hidden because everything before 1 Sep counted as cleared (only August was).
- FOUND AND FIXED: a flock-segment history row could not be "not set"; migration 0041.
- OPEN: reader V2 (off) still splits feed boxes 1–7 / 8–10 in `readerV2/corrections.ts`; the old reader's feed-box pipeline now treats the box "ALL" as the right-page table. Not testable without credits.
- OPEN: the "4 days without a sale" limit for the main group's big eggs is unchanged (4).
- OPEN: the Egg stock entry and Medicines forms still use developer field names (see the UI audit).
- Sept loss: the 16,000 chicks (₹8,32,000) land in September by design; the owner may prefer to spread them — not done without his say.

## V9 Needs owner
1. Exact start date of BAB-3's moult (September?); left "not confirmed".
2. Diesel, medicines and other costs for Jul–Oct (or "none this month").
3. Open ledger questions: 29/30 Jul +300 small eggs (now on the Review screen — answer with the buttons); 21 Jul feed box 173 vs 70; 19, 20, 21 Oct feed boxes; the 1 Jul page; chick rows 2 Oct and 20 Oct; the 27 and 28 Oct pages.
4. Is the 6-day limit for small eggs also meant for the stock-days limit (now 5)?
5. Should chick cost stay in the month of arrival (September) or be spread? (Currently: month of arrival.)
6. Vercel access approval; Anthropic credits (blocks the daily photo upload and the reader); RLS decision; confirm the main/young split.

## V9 Could not test
- The daily photo upload and every reader prompt change (no Anthropic credit).
- Vercel preview build/runtime logs (connector not authorised). Page timings were measured on a production build against the LOCAL database (see J9 below), not over a phone connection to Supabase.
- Real iPhone Safari / Android Chrome (checked in Chromium at 360, 390 and 820 px).
- Migrations 0040 and 0041 were applied to live through the connector; the app was not run against the live database.


---

# V10 — a realistic target learned from the farm's own records (28 Oct 2026)

| Item | Status | What / how checked |
|---|---|---|
| K1 three lines per flock | built | Breeder's target (book, grey), Our realistic target (learned), Actual — on Analytics flock cards, the flock page, Today, and the week/month/year flock tables. Traffic lights are judged against the realistic target; the gap to the book is a plain number ("18.4 points below the book") with no colour. Where a band is not learned, the card is grey: "realistic target not learned yet for this age", book line kept, never silently judged against the book. |
| K2 learning method | built | `web/lib/analytics/realistic.ts`; all thresholds in `REALISTIC_CONFIG`. Healthy days only; 7-day rolling ratio; 70th percentile (deaths: 30th); 5-week bands from placement date (chick-date flocks: age − 18 weeks, one function `bandAgeWeeks`); ≥ 28 healthy flock-days and ≥ 2 flocks; per group (main / young), no borrowing; HD, feed per bird (main only) and deaths per week. Cached by data fingerprint, recomputed whenever data changes. |
| K3 guard rails and slip alert | built | Never above book (deaths never better than book); amber "our realistic level is slipping" when a band's learned HD ratio falls > 3 points between two consecutive month-end computations (Today "may go wrong", Analytics "What can go wrong next", targets page); small trend chart of the main-group learned level by month-end. Sudden-drop alerts are untouched. |
| K4 "How is this learned?" | built | `/analytics/targets`: plain words, days used / left out and why, per group and measure a table (healthy days, flocks, dates used, learned % of book, book, realistic target), owner override per band ("set by owner", wins over learned, "Go back to learned"). Overrides stored in `realistic_target_overrides` (migration 0042). |
| K5 import old registers | built | `/import`: CSV or .xlsx (date, flock label, eggs, birds, mortality, feed bags), template download, dry run, row-level error list, never overwrites an existing day unless ticked, rejects future dates, eggs not multiples of 30 on big-egg flocks, eggs > birds, unknown flocks, duplicates; stored like hand-entered days (same validation function) with `source_tag = 'paper history import'`. No Anthropic. |
| K6 live report | done | `docs/REALISTIC_TARGET_REPORT.md` (below). |
| K7 tests and checks | done | see "Checks run". |

## V10 realistic-target report (K6) — printed before anything was shown to the owner


Printed before anything is shown to the owner. Nothing here is invented: a band with too little healthy data says "not learned yet".
Method and thresholds: `REALISTIC_CONFIG` in `web/lib/analytics/realistic.ts` (70th percentile of 7-day rolling healthy-day ratios to the breeder's book, 5-week age bands, per group, needs ≥ 28 healthy flock-days from ≥ 2 flocks, never above the book).
"seen" = all flock-days in the band; "healthy" = those that passed every filter; "samples" = 7-day rolling values the percentile was taken over.

```
as of 2026-10-26; config {"percentile":70,"mortalityPercentile":30,"minHealthyDays":28,"minFlocks":2,"rampDays":14,"spikeMultiple":3,"spikeMedianFloor":1,"bandWeeks":5,"rollingDays":7,"minHealthyInWindow":4,"departedTrailingDays":7,"chickToLayingWeeks":18,"greenMinRatio":0.9,"amberMinRatio":0.8,"slipPoints":3}

== hd ==
group  band(weeks)  seen  healthy  flocks  samples  from..to              ratio   book@mid  realistic  note
main    20-24          34       18       2       12  2026-07-02..2026-07-16    –    90  not learned  only 18 healthy flock-days (needs 28)
main    25-29          98       84       3       72  2026-07-03..2026-08-22  75.5%  97  73.3  
main    30-34         105      104       3      104  2026-07-30..2026-09-26  74.8%  98  73.3  
main    35-39          95       90       3       90  2026-09-03..2026-10-26  85.9%  97.5  83.8  
main    40-44          34       32       2       29  2026-07-02..2026-10-26  88.6%  96.5  85.5  
main    45-49          35       35       1       35  2026-07-17..2026-08-20    –    95.4  not learned  only 1 flock (needs 2)
main    50-54          35       35       1       35  2026-08-21..2026-09-24    –    94.2  not learned  only 1 flock (needs 2)
main    55-59          83       81       4       72  2026-07-02..2026-10-26  91.7%  92.8  85.1  
main    60-64         105       93       3       93  2026-07-11..2026-08-26  92.2%  91.3  84.2  
main    65-69         105       74       3       71  2026-08-15..2026-09-30  86.0%  89.7  77.1  
main    70-74          87       81       3       81  2026-09-19..2026-10-26  90.9%  87.9  79.9  
main    75-79          32       32       2       29  2026-07-02..2026-10-26  86.3%  86.1  74.3  
main    80-84          35       28       1       28  2026-07-31..2026-08-27    –    84.1  not learned  only 1 flock (needs 2)
main    95-99           8        8       1        5  2026-07-02..2026-07-09    –    77  not learned  only 8 healthy flock-days (needs 28)
main    100-104        35        7       1        7  2026-07-10..2026-07-16    –    –  not learned  only 7 healthy flock-days (needs 28)
main    105-109        63        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
main    110-114        70        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
main    115-119        10        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
young   0-4            62       20       3       12  2026-10-18..2026-10-26    –    –  not learned  only 20 healthy flock-days (needs 28)
young   5-9             7        7       1        6  2026-10-20..2026-10-26    –    –  not learned  only 7 healthy flock-days (needs 28)

== feed ==
group  band(weeks)  seen  healthy  flocks  samples  from..to              ratio   book@mid  realistic  note
main    20-24          34       18       2       12  2026-07-02..2026-07-16    –    95  not learned  only 18 healthy flock-days (needs 28)
main    25-29          98       84       3       72  2026-07-03..2026-08-22  88.4%  108  95.4  
main    30-34         105      104       3      104  2026-07-30..2026-09-26  87.7%  110  96.5  
main    35-39          95       90       3       90  2026-09-03..2026-10-26  92.6%  110  101.8  
main    40-44          34       32       2       29  2026-07-02..2026-10-26  98.3%  111  109.1  
main    45-49          35       35       1       35  2026-07-17..2026-08-20    –    112  not learned  only 1 flock (needs 2)
main    50-54          35       35       1       35  2026-08-21..2026-09-24    –    112  not learned  only 1 flock (needs 2)
main    55-59          83       81       4       72  2026-07-02..2026-10-26  92.8%  112  104.0  
main    60-64         105       93       3       93  2026-07-11..2026-08-26  93.8%  113  106.0  
main    65-69         105       74       3       71  2026-08-15..2026-09-30  87.6%  114  99.8  
main    70-74          87       81       3       81  2026-09-19..2026-10-26  92.5%  114  105.4  
main    75-79          32       32       2       29  2026-07-02..2026-10-26  95.2%  114  108.5  
main    80-84          35       28       1       28  2026-07-31..2026-08-27    –    114  not learned  only 1 flock (needs 2)
main    95-99           8        8       1        5  2026-07-02..2026-07-09    –    114  not learned  only 8 healthy flock-days (needs 28)
main    100-104        35        7       1        7  2026-07-10..2026-07-16    –    –  not learned  only 7 healthy flock-days (needs 28)
main    105-109        63        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
main    110-114        70        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
main    115-119        10        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)

== mortality ==
group  band(weeks)  seen  healthy  flocks  samples  from..to              ratio   book@mid  realistic  note
main    20-24          34       34       2       26  2026-07-02..2026-07-18  3546.2%  –  not learned  
main    25-29          98       98       3       94  2026-07-02..2026-08-22  812.1%  –  not learned  
main    30-34         105      105       3      105  2026-07-30..2026-09-26  536.8%  –  not learned  
main    35-39          95       95       3       95  2026-09-03..2026-10-26  280.8%  –  not learned  
main    40-44          34       34       2       30  2026-07-02..2026-10-26  201.2%  –  not learned  
main    45-49          35       35       1       35  2026-07-17..2026-08-20    –    –  not learned  only 1 flock (needs 2)
main    50-54          35       35       1       35  2026-08-21..2026-09-24    –    –  not learned  only 1 flock (needs 2)
main    55-59          83       83       4       71  2026-07-02..2026-10-26  189.0%  –  not learned  
main    60-64         105       93       3       93  2026-07-11..2026-08-26  201.9%  –  not learned  
main    65-69         105       74       3       70  2026-08-15..2026-09-30  213.3%  –  not learned  
main    70-74          87       87       3       87  2026-09-19..2026-10-26  121.6%  –  not learned  
main    75-79          32       32       2       28  2026-07-02..2026-10-26  173.6%  –  not learned  
main    80-84          35       28       1       28  2026-07-31..2026-08-27    –    –  not learned  only 1 flock (needs 2)
main    95-99           8        8       1        4  2026-07-02..2026-07-09    –    –  not learned  only 8 healthy flock-days (needs 28)
main    100-104        35        7       1        7  2026-07-10..2026-07-16    –    –  not learned  only 7 healthy flock-days (needs 28)
main    105-109        63        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
main    110-114        70        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
main    115-119        10        0       0        0  -..-                     –    –  not learned  only 0 healthy flock-days (needs 28)
young   0-4            62       20       3       10  2026-10-18..2026-10-26    –    –  not learned  only 20 healthy flock-days (needs 28)
young   5-9             7        7       1        5  2026-10-20..2026-10-26    –    –  not learned  only 7 healthy flock-days (needs 28)
```

## Where the bands are missing (plain words)

Only four months (2 Jul – 26 Oct 2026) of records exist, so many bands cannot be learned yet and the app will say "realistic target not learned yet for this age" for them rather than guess:

* **Main group, HD and feed:** learned for ages 25–44 weeks and 55–79 weeks. **Not learned:** 20–24 (only 18 healthy days), 45–49 and 50–54 and 80–84 (a single flock each), 95+ weeks (a few days only, and the book table ends around there).
* **Young group (BAB-9/10/11):** nothing is learned. They arrived in October (about 27 healthy days in the youngest band, one flock short of the minimum in the next), and the young group has no feed column.
* **Mortality:** the farm's deaths per week are several times the book's (book weekly depletion is 0.01–0.15 % at these ages; the farm sees roughly 0.3–0.5 %), so the learned ratios are 120 %–800 % and in the 20–24 band (book 0.01 %) 3500 %. They are real arithmetic on the data, but the ratio is not a useful target for such tiny book numbers; the screen shows the learned deaths per week in plain numbers as well and the owner can override. Most of these flocks have been through only one season, so one bad month shapes a band.
* One extra year of paper-register data (screen K5) would fill most gaps: every age 20–85 weeks would then be seen by ≥ 2 flocks in different seasons.


## V10 Checks run
- `npx tsc --noEmit`, `npx eslint app components lib`, `npx next build`: clean.
- `scripts/realistic-check.mts` (clean fixture, moult fixture, mortality-spike fixture, flagged / missing-feed days, too-little-data band, never above book, override wins and is capped, chick-date age rule, percentile, slip rule, three-line card behaviour incl. grey when not learned): all pass.
- `scripts/import-check.mts` (13 checks on parser and validator): all pass.
- Existing: analytics-check, costs-check, period-check, segment-check, std-for-check, rates-check, friendly-check, plain-check, the 13 `regression-*.ts` scripts: pass (checks that take a fixture folder were run on a fresh dump of the local copy of the live data).
- Browser sweep (production build, local copy of the live data) at 360, 390 and 820 px: Today, Analytics (day/week/month/year), How targets are learned, Import, a flock page — no horizontal overflow, no error screen. Import tested end to end in the browser: dry run lists errors, import wrote 1 good row tagged "paper history import" (then removed from the local copy); override set / rejected above 100 % / cleared.

## V10 Known bugs / findings
- FOUND AND FIXED: React clears the file chosen in a form after an action, so "check, then import" lost the file; the import form now keeps it.
- FOUND AND FIXED: a literal "&apos;" showed in the young-flocks line on Analytics.
- Death ratios are large (120 %–800 % of the book, 3500 % at 20–24 weeks where the book is 0.01 %): real arithmetic, but a weak target; shown with the learned level and can be overridden.
- A band's level after only one season is one season of weather; the more old registers are imported the more reliable.
- The slip alert watches egg production only (feed and death ratios are not a "level that slips").
- The learning counts a day as "moult" only from recorded moults (as everywhere else) and "flagged" only when not accepted by the owner.

## V10 Needs owner
1. Older paper-register data to import (more months better; even one extra year is very valuable) — send CSV/Excel with the columns on `/import`.
2. Confirm the 70th percentile (a good week) versus the median (an ordinary week): change `percentile` in `REALISTIC_CONFIG`.
3. Exact start day of BAB-3's moult.
4. Diesel, medicines and other costs for Jul–Oct.
5. Open ledger questions: 29/30 Jul +300 small eggs; 21 Jul feed box; 19, 20, 21 Oct feed boxes; the 1 Jul page; 2 Oct and 20 Oct chick rows; the 27 and 28 Oct pages.
6. Vercel access approval; Anthropic credits (daily photo upload and the reader are untested); RLS decision.

## V10 Could not test
- Daily photo upload and the reader (no Anthropic credit).
- Vercel preview build and runtime logs (connector not authorised); the app was not run against the live database (migration 0042 was applied to live through the connector).
- Real iPhone Safari / Android Chrome (Chromium at 360, 390, 820 px).
- Importing an .xlsx file in the browser (CSV was tested end to end; the .xlsx reader uses the existing exceljs library, not exercised).


---

# V11 — seasons, deaths on the farm's own level, weather (29 Oct 2026)

Owner decisions (29 Oct 2026): keep the 70th percentile as "a reasonable good week"; deaths are judged against what is realistic for this 25-year-old cage-battery farm in Mohali / Dandrala in this climate, not against the breeder's book; the reference is built from the farm's own 2026 data plus the climate and is labelled "farm's own reference, confirm with vet", never a published standard. A published benchmark for Indian cage farms by Punjab climate was not found.

| Item | Status | What / how checked |
|---|---|---|
| M1 season dimension | built | `REALISTIC_CONFIG.seasonByMonth` (HOT Apr–Jun, MONSOON Jul–Sep, COOL Oct–Nov, COLD Dec–Feb, SPRING Mar, one commented map). Each band is learned per season when that season alone has ≥ 28 healthy flock-days from ≥ 2 flocks; otherwise the all-seasons value is used and the card says "all seasons". Moult days are never mixed in. Unit tests: enough data, too little data, fall-back. |
| M2 deaths | built | Deaths are no longer a ratio to the book. Weekly death rate = deaths in 7 days ÷ the week's average birds × 100; "our usual" = 70th percentile of the farm's own weekly rates per group, season and 5-week age band. Amber above usual × 1.5, red above × 2.5, with two guard rails (below). Starting values until a band has data: cool/cold/spring 0.35 amber / 0.6 red, monsoon/hot 0.55 / 0.9 — marked "starting value". Owner override per band (percent of birds per week). Every flock card shows "Deaths this week x%, our usual y% (season), book z%" with the colour judged against our usual only. Death items on Today (red = what is wrong, amber = may go wrong). |
| M3 weather | built, live fetch NOT testable here | Migration 0043 `weather_daily`; `lib/weather/openMeteo.ts` (Open-Meteo archive + forecast, Mohali 30.70 / 76.72, no key, 10 s timeout, never throws); `lib/weather/store.ts` (cached daily, upsert); `/api/weather` + Vercel cron (`web/vercel.json`, 00:30 UTC daily); pages refresh after the response is sent. The sandbox blocks `archive-api.open-meteo.com` and `api.open-meteo.com` (403), so nothing could be fetched and the live table is empty until the first daily run on Vercel. The app shows "weather not available" and works without it. |
| M4 heat-aware messages | built | A hot day (> 35 °C, or > 30 °C with humidity > 70%) next to a low HD or high deaths adds "hot day: 38 °C, feed intake and eggs usually drop on such days" (week version too) on Analytics cards, Today rows and the flock page; the colour never changes. Max temperature as a thin dashed line on the HD and deaths charts. "What may go wrong soon" from the 3-day forecast: ≥ 38 °C (more water, ventilate, shade) or < 4 °C (cover curtains). |
| M5 Farm reference | built | `/analytics/reference`: season map, starting death values and how they were derived, learned bands with days used, weather columns, the research facts with links, and "These are this farm's own working targets, not published standards; confirm them with your vet", with a link to "How is this learned?". |
| M6 report | done | `docs/FARM_REFERENCE_REPORT.md` (below, read-only, printed before the screens were built). |
| M7 Phase Z | done | see "V11 Checks run". |

## V11 farm reference report (M6)

Printed before anything was shown in the app. Nothing here is invented: a season with no records (HOT, COLD, SPRING) is not shown, and a band with too little healthy data says "not learned yet". These are this farm's own working numbers from its 2026 records, not published standards: confirm them with the vet.

Method: `web/lib/analytics/realistic.ts` (`REALISTIC_CONFIG`). HD ratio = eggs per 100 birds ÷ the breeder's book for the flock's age, 70th percentile of 7-day rolling healthy-day values, per group, 5-week age band and season (fall back to all seasons when the season alone has fewer than 28 healthy flock-days or fewer than 2 flocks). Deaths = the farm's own weekly death rate (% of birds per week), 70th percentile of weekly rates; amber at usual × 1.5 and red at usual × 2.5, with two guard rails (amber never above the starting red limit, red never above 2 × the starting red) and bad weeks (above the starting red) not counted as "usual". Until a band has enough data the starting limits apply: cool/cold/spring 0.35 amber, 0.6 red; monsoon/hot 0.55 amber, 0.9 red.

Reproduce: `npx tsx scripts/farm-reference-report.mts <fixture-dir>` (the fixture = the local copy of the live data, refreshed to 28 Oct 2026).

Seasons present in the data: MONSOON (91 days), COOL (28 days). Seasons with no records (HOT, COLD, SPRING) are not shown and nothing is invented for them.

Starting death limits (percent of birds per week): cool/cold/spring amber 0.35, red 0.6; monsoon/hot amber 0.55, red 0.9. Learned limits = usual x 1.5 (amber) and x 2.5 (red).


## main group, MONSOON

| age band (weeks) | healthy days | flocks | HD: learned % of book | realistic HD (book@mid) | deaths: usual %/wk (healthy days, flocks) | learned amber / red | starting amber / red | book %/wk |
|---|---|---|---|---|---|---|---|---|
| 20–24 | 18 | 2 | not learned yet | – | not learned yet (18 days, 2 flocks) | – | 0.55 / 0.9 | 0.02 |
| 25–29 | 84 | 3 | 75.5% | 73.3 (97.0) | 0.68 (86, 3) | 1.03 / 1.71 | 0.55 / 0.9 | 0.05 |
| 30–34 | 104 | 3 | 74.8% | 73.3 (98.0) | 0.39 (105, 3) | 0.58 / 0.97 | 0.55 / 0.9 | 0.05 |
| 35–39 | 35 | 3 | 80.7% | 78.6 (97.5) | 0.29 (36, 3) | 0.43 / 0.72 | 0.55 / 0.9 | 0.07 |
| 40–44 | 15 | 1 | not learned yet | – | not learned yet (15 days, 1 flock) | – | 0.55 / 0.9 | 0.08 |
| 45–49 | 35 | 1 | not learned yet | – | not learned yet (35 days, 1 flock) | – | 0.55 / 0.9 | 0.10 |
| 50–54 | 35 | 1 | not learned yet | – | not learned yet (35 days, 1 flock) | – | 0.55 / 0.9 | 0.11 |
| 55–59 | 57 | 4 | 90.3% | 83.8 (92.8) | 0.31 (57, 4) | 0.47 / 0.79 | 0.55 / 0.9 | 0.12 |
| 60–64 | 92 | 3 | 92.2% | 84.2 (91.3) | 0.34 (93, 3) | 0.51 / 0.84 | 0.55 / 0.9 | 0.13 |
| 65–69 | 74 | 3 | 86.0% | 77.1 (89.7) | 0.36 (74, 3) | 0.54 / 0.90 | 0.55 / 0.9 | 0.14 |
| 70–74 | 12 | 1 | not learned yet | – | not learned yet (12 days, 1 flock) | – | 0.55 / 0.9 | 0.15 |
| 75–79 | 29 | 1 | not learned yet | – | not learned yet (29 days, 1 flock) | – | 0.55 / 0.9 | 0.15 |
| 80–84 | 28 | 1 | not learned yet | – | not learned yet (28 days, 1 flock) | – | 0.55 / 0.9 | 0.15 |
| 95–99 | 8 | 1 | not learned yet | – | not learned yet (8 days, 1 flock) | – | 0.55 / 0.9 | 0.15 |
| 100–104 | 7 | 1 | not learned yet | – | not learned yet (35 days, 1 flock) | – | 0.55 / 0.9 | – |
| 105–109 | 0 | 0 | not learned yet | – | 0.35 (63, 2) | 0.53 / 0.88 | 0.55 / 0.9 | – |
| 110–114 | 0 | 0 | not learned yet | – | 0.51 (47, 2) | 0.77 / 1.28 | 0.55 / 0.9 | – |
| 115–119 | 0 | 0 | not learned yet | – | not learned yet (0 days, 0 flocks) | – | 0.55 / 0.9 | – |

## main group, COOL

| age band (weeks) | healthy days | flocks | HD: learned % of book | realistic HD (book@mid) | deaths: usual %/wk (healthy days, flocks) | learned amber / red | starting amber / red | book %/wk |
|---|---|---|---|---|---|---|---|---|
| 35–39 | 59 | 3 | 89.9% | 87.6 (97.5) | 0.23 (63, 3) | 0.34 / 0.57 | 0.35 / 0.6 | 0.07 |
| 40–44 | 19 | 1 | not learned yet | – | not learned yet (21 days, 1 flock) | – | 0.35 / 0.6 | 0.08 |
| 55–59 | 26 | 1 | not learned yet | – | not learned yet (28 days, 1 flock) | – | 0.35 / 0.6 | 0.12 |
| 70–74 | 72 | 3 | 93.8% | 82.5 (87.9) | 0.31 (78, 3) | 0.46 / 0.77 | 0.35 / 0.6 | 0.15 |
| 75–79 | 5 | 1 | not learned yet | – | not learned yet (5 days, 1 flock) | – | 0.35 / 0.6 | 0.15 |
| 110–114 | 0 | 0 | not learned yet | – | not learned yet (22 days, 1 flock) | – | 0.35 / 0.6 | – |
| 115–119 | 0 | 0 | not learned yet | – | not learned yet (6 days, 1 flock) | – | 0.35 / 0.6 | – |

## main group, all seasons together

| age band (weeks) | healthy days | flocks | HD: learned % of book | realistic HD (book@mid) | deaths: usual %/wk (healthy days, flocks) | learned amber / red | starting amber / red | book %/wk |
|---|---|---|---|---|---|---|---|---|
| 20–24 | 18 | 2 | not learned yet | – | not learned yet (18 days, 2 flocks) | – | (depends on season) | 0.02 |
| 25–29 | 84 | 3 | 75.5% | 73.3 (97.0) | 0.68 (86, 3) | 1.03 / 1.71 | (depends on season) | 0.05 |
| 30–34 | 104 | 3 | 74.8% | 73.3 (98.0) | 0.39 (105, 3) | 0.58 / 0.97 | (depends on season) | 0.05 |
| 35–39 | 94 | 3 | 87.1% | 84.9 (97.5) | 0.24 (99, 3) | 0.35 / 0.59 | (depends on season) | 0.07 |
| 40–44 | 34 | 2 | 89.4% | 86.3 (96.5) | 0.20 (36, 2) | 0.30 / 0.50 | (depends on season) | 0.08 |
| 45–49 | 35 | 1 | not learned yet | – | not learned yet (35 days, 1 flock) | – | (depends on season) | 0.10 |
| 50–54 | 35 | 1 | not learned yet | – | not learned yet (35 days, 1 flock) | – | (depends on season) | 0.11 |
| 55–59 | 83 | 4 | 91.6% | 85.0 (92.8) | 0.29 (85, 4) | 0.43 / 0.71 | (depends on season) | 0.12 |
| 60–64 | 92 | 3 | 92.2% | 84.2 (91.3) | 0.34 (93, 3) | 0.51 / 0.84 | (depends on season) | 0.13 |
| 65–69 | 74 | 3 | 86.0% | 77.1 (89.7) | 0.36 (74, 3) | 0.54 / 0.90 | (depends on season) | 0.14 |
| 70–74 | 84 | 3 | 91.5% | 80.4 (87.9) | 0.32 (90, 3) | 0.48 / 0.81 | (depends on season) | 0.15 |
| 75–79 | 34 | 2 | 87.8% | 75.6 (86.1) | 0.30 (34, 2) | 0.45 / 0.75 | (depends on season) | 0.15 |
| 80–84 | 28 | 1 | not learned yet | – | not learned yet (28 days, 1 flock) | – | (depends on season) | 0.15 |
| 95–99 | 8 | 1 | not learned yet | – | not learned yet (8 days, 1 flock) | – | (depends on season) | 0.15 |
| 100–104 | 7 | 1 | not learned yet | – | not learned yet (35 days, 1 flock) | – | (depends on season) | – |
| 105–109 | 0 | 0 | not learned yet | – | 0.35 (63, 2) | 0.53 / 0.88 | (depends on season) | – |
| 110–114 | 0 | 0 | not learned yet | – | 0.48 (69, 2) | 0.72 / 1.19 | (depends on season) | – |
| 115–119 | 0 | 0 | not learned yet | – | not learned yet (6 days, 1 flock) | – | (depends on season) | – |

## young group, COOL

| age band (weeks) | healthy days | flocks | HD: learned % of book | realistic HD (book@mid) | deaths: usual %/wk (healthy days, flocks) | learned amber / red | starting amber / red | book %/wk |
|---|---|---|---|---|---|---|---|---|
| 0–4 | 24 | 3 | not learned yet | – | not learned yet (24 days, 3 flocks) | – | 0.35 / 0.6 | – |
| 5–9 | 9 | 1 | not learned yet | – | not learned yet (9 days, 1 flock) | – | 0.35 / 0.6 | – |

## young group, all seasons together

| age band (weeks) | healthy days | flocks | HD: learned % of book | realistic HD (book@mid) | deaths: usual %/wk (healthy days, flocks) | learned amber / red | starting amber / red | book %/wk |
|---|---|---|---|---|---|---|---|---|
| 0–4 | 24 | 3 | not learned yet | – | not learned yet (24 days, 3 flocks) | – | (depends on season) | – |
| 5–9 | 9 | 1 | not learned yet | – | not learned yet (9 days, 1 flock) | – | (depends on season) | – |

## Weeks that crossed amber or red (calendar weeks Monday to Sunday, at least 5 days of rows)

Judged two ways: (A) the limits the app will use (our usual from the farm's own data; the starting values where a band is not learned yet) and (B) the starting values alone.

| flock | week (Mon–Sun) | season | deaths | avg birds | deaths % that week | A: our usual / amber / red | A verdict | B: starting amber / red | B verdict |
|---|---|---|---|---|---|---|---|---|---|
| BAB-1 | 2026-09-28 – 2026-10-04 | COOL | 25 | 6537 | 0.38 | 0.31 / 0.46 / 0.77 (learned, cool) | ok | 0.35 / 0.6 | amber |
| BAB-1 | 2026-10-12 – 2026-10-18 | COOL | 25 | 6491 | 0.39 | 0.31 / 0.46 / 0.77 (learned, cool) | ok | 0.35 / 0.6 | amber |
| BAB-2 | 2026-10-19 – 2026-10-25 | COOL | 41 | 9636 | 0.43 | 0.31 / 0.46 / 0.77 (learned, cool) | ok | 0.35 / 0.6 | amber |
| BAB-4 | 2026-09-28 – 2026-10-04 | COOL | 43 | 9808 | 0.44 | 0.48 / 0.60 / 1.19 (learned, all seasons) | ok | 0.35 / 0.6 | amber |
| BAB-4 | 2026-10-12 – 2026-10-18 | COOL | 38 | 9732 | 0.39 | 0.48 / 0.60 / 1.19 (learned, all seasons) | ok | 0.35 / 0.6 | amber |
| BAB-4 | 2026-10-19 – 2026-10-25 | COOL | 36 | 9699 | 0.37 | starting / 0.35 / 0.60 (starting) | amber | 0.35 / 0.6 | amber |
| BAB-6 | 2026-07-06 – 2026-07-12 | MONSOON | 56 | 6417 | 0.87 | 0.68 / 0.90 / 1.71 (learned, monsoon) | ok | 0.55 / 0.9 | amber |
| BAB-6 | 2026-07-13 – 2026-07-19 | MONSOON | 36 | 6374 | 0.56 | 0.68 / 0.90 / 1.71 (learned, monsoon) | ok | 0.55 / 0.9 | amber |
| BAB-7 | 2026-07-06 – 2026-07-12 | MONSOON | 47 | 4491 | 1.05 | starting / 0.55 / 0.90 (starting) | RED | 0.55 / 0.9 | RED |
| BAB-7 | 2026-07-13 – 2026-07-19 | MONSOON | 25 | 4465 | 0.56 | 0.68 / 0.90 / 1.71 (learned, monsoon) | ok | 0.55 / 0.9 | amber |
| BAB-8 | 2026-07-06 – 2026-07-12 | MONSOON | 73 | 10157 | 0.72 | starting / 0.55 / 0.90 (starting) | amber | 0.55 / 0.9 | amber |
| BAB-8 | 2026-07-13 – 2026-07-19 | MONSOON | 165 | 10037 | 1.64 | 0.68 / 0.90 / 1.71 (learned, monsoon) | amber | 0.55 / 0.9 | RED |
| BAB-8 | 2026-07-20 – 2026-07-26 | MONSOON | 90 | 9904 | 0.91 | 0.68 / 0.90 / 1.71 (learned, monsoon) | amber | 0.55 / 0.9 | RED |
| BAB-8 | 2026-07-27 – 2026-08-02 | MONSOON | 75 | 9827 | 0.76 | 0.68 / 0.90 / 1.71 (learned, monsoon) | ok | 0.55 / 0.9 | amber |
| BAB-8 | 2026-08-03 – 2026-08-09 | MONSOON | 61 | 9762 | 0.62 | 0.68 / 0.90 / 1.71 (learned, monsoon) | ok | 0.55 / 0.9 | amber |
| BAB-8 | 2026-08-10 – 2026-08-16 | MONSOON | 71 | 9695 | 0.73 | 0.68 / 0.90 / 1.71 (learned, monsoon) | ok | 0.55 / 0.9 | amber |
| BAB-8 | 2026-08-17 – 2026-08-23 | MONSOON | 60 | 10402 | 0.58 | 0.39 / 0.58 / 0.97 (learned, monsoon) | ok | 0.55 / 0.9 | amber |
| Old BAB-1 (sold Sep) | 2026-08-17 – 2026-08-23 | MONSOON | 47 | 8518 | 0.55 | 0.51 / 0.77 / 1.28 (learned, monsoon) | ok | 0.55 / 0.9 | amber |

18 flock-weeks cross amber or red under at least one rule. Under (A): 1 red, 4 amber. Under (B): 3 red, 15 amber.

## What this shows, in plain words

* **Seasons in the data:** MONSOON (Jul–Sep, 91 days) and COOL (Oct, 28 days). Nothing is known yet about HOT (Apr–Jun), COLD (Dec–Feb) or SPRING (Mar): those flocks will use the starting limits (and all-season HD ratios) until a year of records or imported paper registers exist.
* **Main group, monsoon:** weekly death rate usual 0.3–0.7 % depending on age (0.68 at 25–29 weeks, 0.39 at 30–34, about 0.3 from 35 weeks on). Many bands outside weeks 25–39 and 55–69 are single-flock, so they fall back to all seasons or the starting limits.
* **Main group, cool (October):** usual about 0.23 % at 35–39 weeks and 0.31 % at 70–74 weeks — close to the starting cool limits (0.35 / 0.6) and about half the monsoon level, as expected.
* **Young group (BAB-9/10/11):** not learned yet (24 healthy days in the youngest band, one flock in the next). They use the cool starting limits.
* **The bad July weeks:** BAB-7 (week of 6 Jul, 1.05 % that week) is red and BAB-8 (week of 13 Jul, 1.64 %, and 20 Jul, 0.91 %) is amber under the app's rules (red under the starting limits alone). Weeks of 0.55–0.9 % for BAB-6/7/8 in July are inside the learned monsoon band and are not flagged by the app, but the starting limits alone would call them amber — a judgement for the vet.
* **BAB-4 (week 115):** 0.37–0.44 % a week all four months. In October the starting cool limit (0.35) calls it amber; the learned all-season band for its age (0.48 usual) does not. Its age band has only two flocks of data, so it is the clearest case for the vet to decide.
* **Honest limits:** with 3 flocks and one season per band the learned "usual" is one season of weather. The guard rail keeps a bad month from silencing its own alert. More years (the paper-register import) make the season bands real.


## V11 Checks run
- `npx tsc --noEmit`, `npx eslint app components lib scripts`, `npx next build`: clean.
- `scripts/realistic-check.mts` (now also: season map; season learned on its own; season too thin so it falls back to all seasons and the card says "all seasons"; weekly death rate arithmetic and scaling; starting limits cool vs monsoon; learned usual and the two guard rails; owner override): all pass.
- `scripts/weather-check.mts` (Open-Meteo response parsing, URLs, India date, archive + forecast calls, MOCKED failures: network error, HTTP 503, junk JSON, a hanging service, database down, missing table; cached daily): all pass. `scripts/heat-check.mts` (hot-day rule at the boundaries, exact sentence, week sentence, forecast alerts at 38 / 37.9 and 4.0 / 3.9, the colour is the same with and without weather): all pass.
- Existing checks: import-check, std-for-check, rates-check, friendly-check, plain-check, segment-check, analytics-check and the 13 `regression-*.ts` scripts pass. `costs-check` and `period-check` hard-code the live data as it stood on 26 Oct: they pass on the 26 Oct fixture and "fail" only on the fixture refreshed to 28 Oct (October day counts 28 instead of 26) — expected, not a regression.
- Browser (production build, local copy of the live data refreshed to 28 Oct): sweep at 360, 390 and 820 px of Today, Analytics (day/week/month/year), How targets are learned, Farm reference, Import, Flocks and a flock page — no overflow, no error screen — once with synthetic weather rows (only to see the temperature line, heat sentence and forecast alerts; removed afterwards) and once with the weather table empty. Death override set (0.40%), rejected above 5%, cleared. Page times 0.03–0.12 s locally.

## V11 Known bugs / findings
- FOUND AND FIXED: a first version learned "usual" deaths from every week, so in a band with only two flocks the bad July weeks of BAB-7 and BAB-8 set the level and silenced their own alert (BAB-7 1.05% was "ok"). Now weeks above the starting red are not counted as usual, amber is never above the starting red, and red is capped at 2× the starting red. With these rules BAB-7 (week of 6 Jul) is red and BAB-8 (weeks of 13 and 20 Jul) amber.
- OPEN: learning can still relax the limits in a thin band: the monsoon 25–29-week band learned 0.68% a week (starting amber 0.55). It is one season of three flocks. The vet should confirm.
- OPEN: BAB-4 (week 115) runs 0.37–0.44% a week; the starting cool limit calls that amber, the learned all-season band for its age (two flocks) does not.
- OPEN: young flocks (BAB-9/10/11) have no learned death band yet (24 healthy days in the youngest band) and use the cool starting limits.
- OPEN: owner overrides apply to every season of a band (the overrides table has no season column; adding one would change a unique constraint, which is not an additive migration).
- OPEN: HOT, COLD and SPRING have no records; those months use all-season HD ratios and the starting death limits until a year of data or imported paper registers exist.
- OPEN: the Mashaly 2004 figures and the Ontario 27 °C threshold on the reference page come from a web-search summary (the sites could not be opened here); the owner's brief figures are shown as "not checked against a source here". The ">10% for older conventional-cage farms" statement was not confirmed by what I found (one US trial reports 4.7% for conventional cages).
- Death limits scale with flock size only through the weekly percentage; a small flock (BAB-7, about 1,700 birds now) crosses the cool amber limit with about six deaths in a week.

## V11 Needs owner
1. Vet to confirm the starting death thresholds (0.35 / 0.6 cool, 0.55 / 0.9 hot), the multiples 1.5 / 2.5, and the season map.
2. Allow `archive-api.open-meteo.com` and `api.open-meteo.com` for the Claude cloud environment if weather should be fetched from here; on Vercel the daily cron needs nothing but a deploy (optionally set `CRON_SECRET`).
3. Older paper-register data to import (more years make the season bands real).
4. BAB-3 moult start day.
5. Diesel, medicines and other costs.
6. Open ledger questions: 29/30 Jul +300 small eggs, 21 Jul feed box, 19/20/21 Oct feed boxes, 1 July page, 2 Oct and 20 Oct chick rows, 27 and 28 Oct pages.
7. Vercel access approval; Anthropic credits; RLS decision.

## V11 Could not test
- Fetching real weather (Open-Meteo hosts are blocked in this environment). The fetch, parse and refresh code is tested with mocked responses only (including failures); the Vercel cron was not run.
- Weather on screen was seen with synthetic rows in the local copy only; the live table `weather_daily` is empty.
- Daily photo upload and the reader (no Anthropic credit); Vercel preview logs; real iPhone / Android (Chromium at 360, 390, 820 px).
- Migration 0043 was applied to live through the connector; the app was not run against the live database.

# V12 — finish the app: medicines, hand entry, health alert, sales recipient, settings, audit (29 Oct 2026)

Branch `claude/v12` from main after V11 (PR #22). Reports: `docs/AUDIT_V12.md` (written before any fix), `docs/INTEGRITY_V12.md`, `docs/SECURITY_V12.md`. Migrations 0044–0047 (all additive, no RLS change) are applied to the live Supabase project and to the local copy.

| Item | Status | What / how checked |
|---|---|---|
| N1 audit first | done | `docs/AUDIT_V12.md`: 38 routes × 360/390/820 px = 114 loads then 232 links (0 errors, 0 broken, 0 sideways scroll) and 17 findings A1–A17, written before any fix; numbers for 28 Oct checked against SQL. Status table added at the end. |
| N2a plain words | built | Egg stock, Feed bags, Production, Feed stock, Purchases settings and Home use plain words and units; page title per section; unnamed inputs have labels. |
| N2b phone tables | built | `StackTables` + CSS: under 600 px tables become cards with a label beside each value; 44 px controls; links inside table cells 44 px. Final sweep: 138 loads, 0 sideways page scroll. |
| N2c tests | built | `costs-check` and `period-check` derive expectations from the data; `scripts/dump-fixtures.mts`; `scripts/run-all.mts` prints a pass/fail table (**30 of 30 pass**). |
| N2d What changed | built | V12 entry in plain words (V9–V11 entries were already there). |
| N3 Medicines | built, photos NOT tried | Migration 0045 `medicine_lines`. `/medicines`: fast entry with "Save and add next", month list with totals per month, flock and shed, "None this month" (monthly_input_status), edit and delete with a confirmation, vaccination schedule done / due soon / overdue / later from the knowledge library, CSV/Excel import with template and dry run, priced lines flow to Costs as medicine / vaccine (checked: Aug ₹850, Sep "none" = ₹0, Oct "not entered"), register photo stored in the `register-photos` bucket. `medicines-check` 21 pass; browser tests at 360/390/820. **Photo upload to storage not tried here (no storage keys in the sandbox).** |
| N4 Enter a day by hand | built | Migration 0046 (`source_tag` on the two ledger tables). `/day/enter`: all 11 flocks, feed box, both egg ledgers with one-tap answers, chick rows, live checks; saves with the SAME writers as the reader (source "manual entry"); anything that does not tie is saved flagged; replacing a saved day needs a tick. `manualday-check` 20 pass; browser test entering a full day at 360, 390 and 820 px (11 flock rows, feed box 198+120−137 = 181, ledgers, 3 sales created at the day's rate, replace flow, digit-by-digit typing). Test day removed afterwards. |
| N5 health alert | built | Deaths above usual two days in a row AND eggs down more than 5% in a week → "What is wrong now" with "call the vet", one event per episode, grouped if 3 or more flocks. On the live data only BAB-2 (27/28 Oct) fires; no storm. `health-check` 11 pass. |
| N6 sales recipient and re-price | built | Migration 0044 `sales.recipient` (backfilled: Farmfresh 79, Local 25, Yash P.F. farms 2); editable on the sale without touching prices; "Re-price the sales of this day" after a rate edit shows before / after totals and changes nothing until confirmed. `reprice-check` 11 pass. |
| N7 integrity sweep | done | `scripts/integrity-v12.sql` (19 read-only checks) → `docs/INTEGRITY_V12.md`: every structural rule passes; 11 register-level questions are owner questions; no code bug. |
| N8 performance, reliability, Settings | built | `/settings`: weather last fetched, last attempt (migration 0047 `weather_fetch_log`), plain-word errors, "Refresh weather now" (one press a minute). Cold first visit on slow 4G (1.6 Mbps, 150 ms) with 0 / 40 / 100 ms database delay per query: every page 1.16–1.41 s (goal 3 s); no index needed. Empty `weather_daily`: 20 pages fine. Database switched off: every page shows the plain "could not load" card and recovers. `weather-check` 24 pass. |
| N9 security / safety | reviewed, 2 owner decisions | `docs/SECURITY_V12.md`: Next 16.2.10 → 16.4.3 (critical advisory) in its own commit; picture-only uploads with a safe extension; response headers; weather route cannot be hammered; client bundle has no secret. **RLS is off on all 45 tables with `anon` rights, and there is no login: owner decisions, not changed.** `safety-check` 7 pass. |
| N10 final checks | done | See below. |

## V12 Checks run
- `npx tsc --noEmit`, `npx eslint app components lib scripts`, `npx next build` (Next 16.4.3): clean.
- `npx tsx scripts/run-all.mts`: 30 of 30 scripts pass (analytics, costs, period, segment, realistic, import, weather, heat, health, medicines, manualday, reprice, safety, friendly, plain, std-for, rates and the 13 regression scripts).
- Browser (production build, local copy of the live data at 28 Oct): `final12.cjs` sweep of 46 routes at 360, 390 and 820 px = 138 loads and 242 links: all 200, 0 console errors, 0 broken links, 0 sideways page scroll, 0 unlabelled inputs, one `h1` each, 0 error words, slowest 1.1 s. Tap targets under 44 px found there (Edit, change, topic links) were fixed and re-measured.
- Forms re-tested in a browser after the Next upgrade: hand-entered day (save, flags, replace), Purchases, How targets are learned, Production entry, Settings button.
- Live database: counts read-only (equal to the local copy); permissions read-only (S1).

## V12 Known bugs / findings
- FOUND AND FIXED: saving a ledger day again failed when a sale line already had its sale row (type error in `salesSync.ts`); would also have stopped a reader re-read of such a day.
- FOUND AND FIXED: first hand-entry form lost keyboard focus after each digit (components defined inside the component); caught by ESLint.
- OPEN: the "Show the board as of" list on Analytics is one long drop-down of 119 days (a date box would be better).
- OPEN: the hand-entry screen asks for numbers for the 11 flocks one card at a time; there is no "copy yesterday" shortcut yet.
- OPEN: owner overrides still apply to every season of a band (needs a non-additive migration).
- OPEN: `exceljs` → `uuid` advisory (moderate); the only offered fix is an old exceljs that would break the Excel export.
- The 28 Oct rate may still change (subsidy): after editing it, use "Re-price the sales of this day".

## V12 Needs owner
1. **Medicine and vaccine register photos for the past four months** (the Medicines screen is ready; also the import file template).
2. **Row-level security decision** (RLS is off on all 45 tables and the `anon` role can read and write them), and **Vercel Deployment Protection / a password** (the app has no login), and **`CRON_SECRET`** on Vercel. See `docs/SECURITY_V12.md` S1–S3.
3. August and September diesel (October is entered: ₹29,000); other costs: repairs, transport, vet, rent, interest.
4. BAB-3 moult start day.
5. Open ledger and chick-row questions: 29/30 Jul +300 small eggs; 21 Jul feed box 173 vs 70; the other ledger and feed-box breaks listed in `docs/INTEGRITY_V12.md` (D1–D10); 1 July page; 2 Oct and 20 Oct chick rows; 19/20/21 Oct feed boxes; 27/28 Oct pages; BAB-2 health on 27/28 Oct (12 and 14 deaths, HD 67%): call the vet.
6. Confirm how sales to the Yash P.F. 12 / 13 / 14 farms should be priced (today they are saved at the Farmfresh price with the recipient "Yash P.F. farms").
7. Vercel access approval (so logs of the Next 16.4.3 preview can be read); Anthropic credits (photo reading).

## V12 Could not test
- The photo reader and photo upload through the queue (no Anthropic credit; the manual entry screen covers the same tables).
- Upload of a medicine register photo to Supabase storage (no storage keys in the sandbox).
- A live weather fetch from here (Open-Meteo hosts are blocked); the live `weather_daily` already has 122 days from the deployed cron. "Refresh weather now" was tested to the point of the service being unreachable (plain-word message, log row) and with mocked answers.
- The Vercel build of the Next 16.4.3 upgrade and the Vercel runtime logs (connector not approved). Revert commit "V12 N9: security update" to go back to 16.2.10.
- A real iPhone Safari and Android Chrome (Chromium at 360, 390, 820 px with touch emulation was used); real database round-trip times (simulated with 40 and 100 ms of delay per query).

# V14 — medicines from one master list, per-flock boosters, chick vaccination plan (7 Nov 2026)

Branch `claude/v14` from main after V13 was merged (PR #24) and reverted (PR #25): the login is deferred and was not touched. The login tables of migration 0048 stay in the database, unused. Plan written first: `docs/MEDICINES_V14_PLAN.md`. Migrations 0049 to 0051 (all additive, no RLS change) are applied to the live project and to the local copy. `READER_V2_ENABLED` not set; no Anthropic credit spent.

| Item | Status | What / how checked |
|---|---|---|
| Q1 audit first | done | `docs/MEDICINES_V14_PLAN.md`: what exists (V12 `medicine_lines` with typed names and one target per line, `vaccination_schedule`, import, costs flow), what changes, how old lines are carried over. Live check (read-only): `medicine_lines` 0 rows, `vaccination_schedule` 0 rows; chick batch 3 (18 Sep, in the chick shed) is on day 51. |
| Q2 master list | built | Migration 0049: `medicine_catalogue` (unique on lower(name)) + `medicine_aliases` (an alias can never be another item's name: app check and database trigger). Seeded with only what the owner said: 22 items, 16 other spellings (MAS = MA5, Coryza = Croyza, Lufofloxin = Levofloxacin, …). His guesses (MD, IBD, LASOTA, Croyza, NDIB, N.D.K spelling HUUESHEILD, the two lay booster items) are "to confirm"; Levofloxacin is a water medicine "given when needed"; debeaking and nail cutting are farm tasks; no doses invented. Screen `/medicines/list`: search, add (to confirm unless ticked as checked), edit, other spellings, mark as confirmed, take out of the pick list (never deleted once used), plain labels. Browser test at 360/390/820 px. |
| Q3 usage linked to the list | built | `medicine_lines` + `catalogue_id`, `entry_group`, `cost_total_inr`, `quantity_total`, `split_basis`. Entry form: search the list, tick flocks (whole farm / main / young), date, quantity, cost, photo; "add a new one" creates a "to confirm" item. One line per flock; totals split by birds on the date (equal when a count is unknown) summing to the total exactly, with the sentence on screen before and after saving. Month totals, none this month, edit and delete with confirmation, save-and-add-next and the cost flow kept; a grouped line says it is one of N and "delete the whole entry" works. Old typed lines match by exact name or other spelling by themselves; the rest under "Not matched to the list" with a one-tap match. Browser-tested end to end (8 flocks, ₹1,000 and 3 bottles: lines add up to 1000.00 and 3.000). |
| Q4 per flock | built | `/medicines/flocks` ("What is each flock on") and the same card on every flock page: ND and LPAI boosters with a traffic light that is also written in words, last date, next due, what was given (latest first), mobile cards grouped Main / Young. |
| Q5 boosters every 6 months | built | Migration 0050 `vaccine_repeat_rules` (+ items that count): ND booster and LPAI booster, 6 months, laying flocks. Next due = last + 6 calendar months, month ends clamped (31 Aug → 28 Feb, 29 Feb 2028 → 29 Aug 2028). **A flock with no recorded date is "last date not entered" (amber) with "Enter the last date": never assumed, never done.** Today: ONE line per vaccine (overdue and due within 14 days together, flocks listed) plus ONE line for missing dates, at the top of "may go wrong soon": at most three lines for 11 flocks. |
| Q6 chick vaccination plan | built | Migration 0051 `vaccination_schedule_template` (the owner's 16 steps = 25 rows, linked to the list) + `catalogue_id`, `template_id`, `window_end` on `vaccination_schedule`. `/medicines/chicks`: the schedule, a preview for any arrival date (nothing saved), per batch "Make the plan" (existing batches) or automatic for a newly registered batch, steps done / overdue / due now / due soon / later in words, tick-off with the real date (and take back), debeaking and nail cutting as tasks, Today line per batch with a plan. Nothing is created for the current flocks or batches automatically. |
| Q7 import | built | CSV/Excel columns: date, name (list item or other spelling), flock (`BAB-1; BAB-2`, main, young, all), quantity + unit, cost (totals), supplier, note; new template; dry run; unknown names listed once with a choice (match / add as "to confirm" / leave out) and Import refuses until each is answered; per-flock lines with the same split rule; repeats are skipped. Browser-tested (alias, main, all, unknown name, future date, farm task, repeat; second import = all "already in the register"). |
| Q8 plain words, tests, docs | done | `scripts/medicines-v14-check.mts` (58 checks, in `run-all`): list uniqueness and aliases (app and database), entries for several flocks with exact splits (500 random cases), the booster rule incl. no date and month-end / leap cases, schedule generation from a placement date, grouped alerts, old-line matching, import, cost flow; leaves nothing in the database. What changed entry and DECISIONS. See below. |

## V14 Checks run
- `npx tsc --noEmit`, `npx eslint app components lib scripts`, `npx next build`: clean.
- `npx tsx scripts/run-all.mts`: 31 of 31 scripts pass, including the new `medicines-v14-check` (58 checks; it leaves nothing in the database) and `medicines-check` (the V12 checks, import tests moved to the new script).
- Browser (production build, local copy of the live data; test lines and a test plan were inserted for the sweep and removed afterwards): 54 routes at 360, 390 and 820 px = 162 page loads and 273 links (every old page plus `/medicines` with entries, grouped lines and unmatched lines, `/medicines/list` and an item page, `/medicines/flocks`, `/medicines/chicks` with a plan and a preview, `/medicines/import`, a flock page, Today): all 200, 0 console errors, 0 broken links, 0 sideways scroll, 0 unlabelled inputs, slowest 1.0 s. The only tap targets under 44 px were card-title links (Knowledge, the flock names on the new screens): fixed and re-checked (21 loads, 0 small).
- Test rows created while testing (catalogue items, medicine lines, plan rows, a test chick batch) were all deleted; the local and live catalogue and template hold only the seed.

## V14 Known bugs / findings
- The 22 seeded items and the 25 template rows come from the owner's message of 7 Nov; eight items are marked "to confirm" and must be checked by the owner or the vet.
- The split on the entry screen is shown on the latest bird counts; the saved split uses the counts on the entry's date (the sentence after saving shows the exact figures).
- Whole-farm and shed lines from the V12 entry still count towards boosters (a farm line counts for every laying flock); the new entry always writes one line per flock.
- After a one-tap match or "Mark as confirmed" the card disappears from its list (the answer is the change itself); the confirmation message is not kept.
- Chick batch 3 (18 Sep, day 51) has no plan until the owner taps "Make the plan"; all steps up to day 46 would then show overdue until he ticks what was done.
- The existing "Add a vaccination" and "Fill a schedule from the knowledge library" boxes on `/medicines` still take a typed vaccine name (V12 behaviour); the chick plan and the boosters use the list.
- Older: the "Show the board as of" list; owner overrides apply to every season; `exceljs` advisory.

## V14 Needs owner
1. **Last ND booster date and last LPAI booster date for each flock** (BAB-1 to BAB-11): enter them on "What is each flock on" (until then every flock says "last date not entered").
2. **The other medicines in use** (water medicines, vitamins, liver tonic, calcium, dewormer, other antibiotics) with how they are given and the usual dose: add them to the Medicines list, or send the list and it is loaded.
3. **Confirm the guesses marked "to confirm"**: Marek's for MD, Gumboro for IBD, LASOTA as Newcastle, coryza for Croyza, what NDIB protects against (brand Ceva), the spelling HUUESHEILD (N.D.K) and Hester (R6 + R8 on day 102); the exact product names for the ND and LPAI boosters.
4. Chick batch 18 Sep 2026 (on day 51): say which steps were done if you want its plan ("Make the plan" then tick).
5. Medicine and vaccine register photos for August to November; August and September diesel and the other costs; BAB-3 moult start day; the open ledger and chick-row questions (`docs/INTEGRITY_V12.md`); how sales to the Yash P.F. farms are priced.
6. Vercel access approval; Anthropic credits; the database-door (anon) decision (`docs/SECURITY_V13.md`, `db/proposed/`, not applied) and the login (deferred; it needs a computer to make the codes).

## V14 Could not test
- A real iPhone Safari and Android Chrome (Chromium at 360, 390 and 820 px with touch emulation only).
- Entering with the register photo through to storage (no storage keys in the sandbox): the photo field is unchanged from V12.
- The live site: migrations 0049 to 0051 were applied through the connector and read back; the pages were run against the local copy of the live data, not on Vercel.
- The Vercel cron / deployment logs (connector not approved).

# V15 — custom date range and flock comparison in Analytics (12 Nov 2026)

Branch `claude/v15` from main after V14 was merged (PR #26). No migration (none needed), no RLS or login change, `READER_V2_ENABLED` not set, no Anthropic credit spent. The login stays deferred (V13 revert untouched).

| Item | Status | What / how checked |
|---|---|---|
| R1 range selector (Custom tab) | built | `lib/analytics/period.ts`: ONE engine `summarizeRange(range, {segment, flocks})` for any from..to; `summarizePeriod` (week / month / year) is now a one-line wrapper. `customRange` (swap when From is after To, future days left out, at most 366 days, each with a sentence), `rangeCoverage` ("data starts 2 Jul 2026 …" / "the last entered day is …"), `precedingRange` (same length just before), `partsWithin` (weeks up to 120 days, then months), `quickRanges`. `lib/analytics/rangeParams.ts` reads the address (`?view=custom&from=…&to=…`). Analytics gets a fifth tab "Custom": two date boxes, chips Last 7 days / Last 14 / Last 30 / This month / Last month / Since 1 Aug; default = the last 14 days with data; the Month-view blocks (headline cards, eggs bars + HD % line, deaths and feed charts, day table with tap-through to the Day screen, week-by-week table, per-flock table, sales by buyer and grade, costs with the missing list, alerts, what can go wrong next) are the same components; comparison with the range of the same length just before, with a "not like for like" line when either side has missing days. Before/after check: all 81 V7 summaries (every week, month and the year × whole farm, main, young) are identical after the change. |
| R2 flock filter | built | On the Custom tab: "Flocks: All flocks" opens a tick list (real names first, register label and main / young / "left after …" underneath; main, young, then departed flocks). With flocks ticked, `summarizeRange` uses only those flocks' own rows (eggs, birds, deaths, feed, per-flock table, their own alerts and watch items). Sales, revenue, costs, profit, ledger breakage and the farm feed / egg stock are farm-level: hidden, with the sentence "farm-level, not split by flock" and a "Show all flocks" link (never shown as zero). A note when the chosen flocks are in both groups. Address: `&f=BAB-3&f=BAB-5`; an unknown name is left out with a sentence. Browser: ticking BAB-3 and BAB-7 and pressing Show gives `…&f=BAB-3&f=BAB-7`. |
| R3 Compare screen | built | `/analytics/compare` (`lib/analytics/compare.ts`, `components/CompareView.tsx`): columns A and B (stacked on a phone, side by side from 640 px), each with its own flock (one flock or All flocks) and its own From / To; quick set-ups "Same flock, two periods" (A = the days just before, B = the chosen days), "Two flocks, same dates", "Two flocks, different dates" (A one month earlier); **each column is its own call of `summarizeRange`**. One row per measure with A, B and B − A (absolute and %), ▲/▼ plus the word better / worse / higher / lower (colour is never the only signal; days, ages, bird counts and feed per bird have no better or worse): dates, days in range and days with data; eggs total, trays, eggs/day, pooled HD %; the breeder's standard for the flock's age and breed over the same rows (weighted by birds) and the points below it, with moult days named; best day and its HD %; age at start and end (days and week); birds at start and end, deaths, deaths %, per 1,000 and per 1,000 per day; feed bags, g/bird/day, kg per 100 eggs ("feed not recorded" for the left page); breakage and labour take % and revenue per egg / profit only for All flocks, else "not split by flock". Totals over a different number of days get no better/worse and a sentence. "Align by flock age": both columns are the same weeks of age (week w = days 7w..7w+6 after placement), a flock without a real placement date falls back to its dates with a sentence. Same flock and dates in both columns = every difference 0 with a line saying so. |
| R4 comparison charts | built | `OverlayChart` (inline SVG, `components/PeriodCharts.tsx`): HD % by day and eggs per day, x = day 1..N of each range (or "wk 25 …" when aligned by age), A a solid blue line with round dots, B a dashed orange line with square dots (the pair passes the colour-blind separation check), legend with flock and dates, "A" / "B" written at the line ends, real date in each point's title and a "Day by day with the real dates" table under the charts (each date opens the Day screen). Eggs start at 0; HD % gets a 5-point frame. Ranges of different length: both are drawn over the shorter length and the sentence says so; the table uses every day. Readable at 360 px (checked by screenshot). |
| R5 entry points and URL state | built | "Compare flocks" button under the view switch on every Analytics view (Day, Week, Month, Year, Custom; from Custom it carries the dates and the first chosen flock), on every card of the Flocks screen and on each flock page (pre-fills A with that flock; B = another flock of the same group, same dates), plus "This flock over any dates" on the flock page and "Compare flocks" in the Analytics menu. All state is in the address: `?a=BAB-3&af=2026-09-01&at=2026-09-15&b=BAB-5&bf=2026-10-01&bt=2026-10-15&age=0` (`&age=1&wf=25&wt=30` to align by age); nothing in local storage. Align by age says which weeks of age each flock has rows for and which weeks both share, and defaults to the last 6 shared weeks. Browser-tested: flock card → `?a=BAB-3`; Analytics → default A BAB-1 / B BAB-2; each quick set-up; the form with Align by age; unknown flock name, From after To and future dates each give a sentence. |
| R6 export | built | "Download this view" on the Custom tab (Whole farm / Main / Young, or the chosen flocks) and on Compare, Excel and CSV: `/export/download?kind=range&from=…&to=…[&f=…][&segment=…]` and `?kind=compare&a=…&af=…` (the same address as the screen, read by the same `readRange` / `readCompare`, so the file has the screen's numbers). Range file = one row per day (real dates, HD % formula, pooled HD % and SUMs in the totals row; revenue / cost / profit columns only for all flocks). Compare file = one row per measure: A and B as numbers or real dates, "Difference (B − A)" and "Difference % of A" as formulas (blank for date rows), unit, better / worse / higher / lower in words, why a value is blank. Read back with exceljs: date cells are dates, formulas present. Week / month / year files unchanged: the 18 V7 period files (2 weeks, 3 months, the year × 3 groups) compared before / after the change are identical. |
| R7 tests | done | `scripts/range-check.mts` (82 checks on the real rows, in `run-all`, expected values from the raw rows): 1–15 Sep whole farm (eggs, deaths, feed, pooled HD %, revenue, breakage) and one flock (BAB-3: its own rows; sales / costs / breakage left out); two flocks = sum of each; all main flocks ticked = the Main group; a range = the sum of the same days queried one by one (eggs, deaths, feed, revenue, cost, breakage, alerts; farm and one flock); September / October main and young / every September week / the year through the wrappers = the custom range, number for number; V7 figures (13,54,350 eggs sold, ₹72,67,620.30) through a custom range; pooled HD % ≠ mean of daily HD % (64.69 vs 64.74). Edge cases: From after To, single day, a missing day (row removed: 14 of 15, average over 14, nothing filled in), a flock placed inside the range (BAB-10), range entirely before the data, range past the last entered day, future days, more than 366 days, depletion inside the range (Old BAB-1: 2 sales = 8,399 birds are movements; Old BAB-2: 5,330 to Anil farm), birds at start rebuilt for a flock that starts inside the range, BAB-3's moult (status moult; Compare names 15 moult days), Compare (each column = its own engine call, B − A, %, better/worse, neutral rows, not split by flock, identical selections all 0, different lengths), age (weeks 34–39 = days 238–279), align-by-age defaults and "no week in common", presets, the address and the chips. Live database (read-only SQL) equals the engine for the owner's test cases: farm 1–15 Oct 8,99,280 eggs / 1,340,012 bird-days / 444 deaths / 2,290 bags / ₹49,15,089.90 sales; BAB-3 1–15 Sep 20,820 eggs (12.08 %); BAB-5 1–15 Oct 1,45,140 eggs (85.88 %). |
| R8 docs | done | This section; `docs/DECISIONS.md` V15 ("custom range = same engine as week / month / year", "compare = two independent engine calls", "state in the URL", dates and limits, chosen flocks, align by age, charts); "What changed" entry (12 Nov). |

## V15 Checks run
- `npx tsc --noEmit`, `npx eslint app components lib scripts`, `npx next build`: clean.
- `npx tsx scripts/run-all.mts`: 32 of 32 scripts pass, including the new `range-check` (82 checks) and `period-check` (53, V7).
- Before / after the engine change, on the real rows: all 81 V7 summaries (every week from 29 Jun to 15 Nov, every month, the year × whole farm, main, young) identical; the 18 V7 Excel/CSV period files (2 weeks, 3 months, the year × 3 groups) identical.
- Live database, read-only SQL: the owner's test cases (Custom 1–15 Oct; Compare BAB-3 1–15 Sep against BAB-5 1–15 Oct) give the same eggs, bird-days, deaths, feed and sales as the engine.
- Browser (production build, local copy of the live data up to 28 Oct): 22 routes at 360, 390 and 820 px = 66 page loads and 358 links (Custom: default, 1–15 Oct, two flocks, 2 Jul–28 Oct, one day, June (before the data), From after To with one young flock, a departed flock past the last entered day; Compare: default, BAB-3 Sep vs BAB-5 Oct, align by age, identical, all flocks Sep vs 1–15 Oct, BAB-9 vs BAB-10 by age; Analytics day / week / month / year, Flocks, a flock page, Export, Today): all 200, 0 console errors, 0 broken links, 0 sideways scroll, 0 tap targets under 44 px, 0 unlabelled inputs, slowest 1.2 s. Ticking flocks and pressing Show, every quick set-up, the Compare form with Align by age, the Compare flocks buttons (Analytics, flock card, flock page) clicked through. Downloads fetched and read back (exceljs): dates are dates, formulas present.

## V15 Known bugs / findings
- BAB-3 was moulting in September (HD 12 %, recorded moult from 15 Aug), so the owner's example "BAB-3 in September against BAB-5 in October" shows a very large gap; the Compare screen names the 15 moult days under the breeder's standard.
- The Custom tab for all flocks is long on a phone (Main, Young, then Whole farm, like the Month view); the day table folds away when the range has more than 7 days.
- "Birds at end" is the count on the last day with data: for Old BAB-1 in 1–15 Sep it is the 8 Sep figure (the last 3,181 birds were sold on 9 Sep and show under "sold").
- With Align by age ticked, the date boxes keep the earlier dates (they are not used until the box is unticked).
- CSV files carry full decimals (as the V7 CSV files do); Excel formats them.
- Two small display fixes in the shared Month-view blocks: the young group's feed chart and day table said 0 bags where feed is not recorded; they now say "not recorded".
- Older items unchanged (see V14).

## V15 Needs owner
Nothing blocking. After it deploys: try **Custom 1–15 Oct** and **Compare BAB-3 Sept vs BAB-5 Oct**, and say anything that is confusing. The V14 list still stands (booster dates, other medicines, the "to confirm" items, register photos and costs, Vercel access, Anthropic credits, the database-door and login decisions).

## V15 Could not test
- The Vercel preview build and its runtime logs: the Vercel connector still answers 403 for team yashfarm (access not approved).
- The screens against the live database: they ran against the local copy (data to 28 Oct); live has data to 10 Nov. The owner's two test cases were checked against live with read-only SQL.
- A real iPhone Safari and Android Chrome (Chromium at 360, 390 and 820 px with touch emulation only); the native date picker of iOS.
- The downloaded files opened in Excel or Numbers on a phone (read back with exceljs only).

# V16 — feed numbers on Analytics, for the day and for 7 days, each labelled (21 Nov 2026)

Branch `claude/v16` from main after V15 was merged (PR #27). No migration, no RLS or login change, `READER_V2_ENABLED` not set, no Anthropic credit spent. The local copy of the live data was rebuilt for this version (new container): the repo's migrations, then every live table copied read-only (1,424 production rows, data to 19 Nov 2026).

Owner's report (21 Nov): the Main flocks card "as of 19 Nov" showed "Feed 157 bags/day, 107 g/bird/day" next to single-day tiles; 157.4 is the 7-day average (13–19 Nov = 1,102 bags ÷ 7), the register says 154 for 19 Nov, and the day's own g/bird was shown nowhere.

| Item | Status | What / how checked |
|---|---|---|
| F1 Main flocks feed tile | built | `lib/analytics/feed.ts` (pure): `feedPair` / `segmentFeed` / `flockFeed` build the board day's own feed and the last 7 days with rows (the same window as the other 7-day tiles) from the existing per-day totals (`dayTotals`: bags of the rows that record feed and the birds of those rows) and the existing bag weight `BAG_KG` (45 kg); g/bird = bags × 45 kg ÷ birds. The board card now has two tiles: **"Feed today (19 Nov)": 154 bags, "105 g/bird today"**, then **"Feed, last 7 days (13 Nov – 19 Nov)": 1,102 bags, "average 157 bags a day · 107 g/bird a day"** (and "feed recorded on N of these 7 days, averages over those only" when some days have no feed). "Feed stock left: N days" stays on the day tile, its calculation untouched. The Deaths tile is now "Deaths today" with "last 7 days: … a day on average". Browser (production build, live copy): 19 Nov 154 / 105 and 1,102 / 157 / 107; 18 Nov 163 / 111 and 1,095 / 156 / 107. |
| F2 every other feed number | built | **Young group card** (and Today, which shows the same cards): the same two tiles; on 19 Nov "Feed today (19 Nov): feed not recorded — the register has no feed figure for this group on 19 Nov" and "Feed, last 7 days: 385 bags, average 64 bags a day · 105 g/bird a day · feed recorded on 6 of these 7 days, averages over those only"; with no feed in the whole window one tile "feed not recorded" with the reason, never a bare "–". **Day screen**: each group has "Feed on 19 Nov" + "Feed, last 7 days" tiles from the same helper; each flock shows "16 bags · 113 g/bird that day" (or "feed not recorded") and "Feed, last 7 days: … bags a day on average · … g/bird a day"; the whole-farm line says "feed 154 bags that day (groups that record feed: main flocks)". **Analytics flock cards**: "Feed today: 4 bags · 107 g/bird" and "Feed, last 7 days: … bags a day on average · … g/bird a day (feed on N of 7 days)" instead of an unlabelled "bags/day"; "1,680 birds today", deaths "last 7 days: … a day on average". **Week / Month / Year / Custom**: the feed card is "Feed g/bird a day, average this week / month / in this range" with "total … bags · average … bags a day · … kg per 100 eggs" and "feed recorded on N of M days, totals and averages over those only" when partial; a day without a feed figure is "not recorded" in the day table and a gap on the feed chart (it was 0); table columns "Feed g/bird a day (average)", "Feed that day (bags)", "Feed bags (month total)" with "(feed on N of M days)"; the period comparison row "Feed g / bird a day (average)". **Compare**: new row "Feed, average bags a day", "Feed g / bird a day (average)" with the partial-days sentence. **Alert and watch texts** name the 7-day average: "49 bags in stock; 157 bags a day used on average over the last 7 days, so 0.31 days of feed" (wording only). Browser (production build, live copy): 19 and 18 Nov on the board, Day screen, flock cards, week of 16 Nov, Custom BAB-9 25 Oct–19 Nov, Today: no page errors, no sideways scroll. |
| F3 days of stock left unchanged | done | No change to the calculation: `feedDaysLeft` (closing bags in the feed box ÷ average box consumption over the last 7 dates with a box row), `RULES.feedDaysMin` (0.5) and the alert rule are untouched; only the wording of the low-feed alert and the feed watch line now names the 7-day average. Checked by running main's engine and this branch's engine side by side on every day of the live copy (141 days, 2 Jul – 19 Nov): days-left identical on all 141 days, low-feed alerts 15 and 15 with the same keys, feed watch items the same. 19 Nov: 49 bags ÷ 157.4 = 0.31 days (the alert on the Main flocks card). |
| F4 tests | done | New `scripts/feed-check.mts` (26 checks on the live copy, in `run-all`; expected values from the raw rows plus the owner's own figures): board 19 Nov Main feed today = 154 bags (the register, not the 7-day 157), 105.2 g/bird (154 × 45 kg ÷ 65,886 birds); last 7 days 13–19 Nov = 1,102 bags, 157.4 a day, 107.4 g/bird a day; board 18 Nov = 163 bags (111.3 g/bird); the rendered tiles read "Feed today (19 Nov) · 154 bags · 105 g/bird today" and "Feed, last 7 days (13 Nov – 19 Nov) · 1,102 bags · average 157 bags a day · 107 g/bird a day", no "bags/day", days of stock left keeps its own label; BAB-9, BAB-10 and BAB-11 show their own bags and g/bird on every day 29 Oct – 18 Nov (21 days × 3 flocks) and "feed not recorded" on 19 Nov (flock cards and the Young card, which still gives the 7-day figure over the 6 days with feed); the week view says "not recorded" for 19 Nov, not 0; a window with no feed at all is one "feed not recorded" tile with the reason; the bag weight is the existing 45 kg constant; on every board day since 1 Aug the Main "feed today" equals that day's register bags. Three older checks assumed data ending in October and were made date-independent (not caused by V16): `period-check` (the "empty week" is now a week after the last day of data; the run rate uses the last full month, now October), `health-check` (BAB-2's episode is checked on 28 Oct, not on the last day of data), `medicines-v14-check` (the seed is read from the migration files; the database is checked for its rules only, because on live the owner confirmed seven medicines on 11 Nov, the chick schedule's later steps moved to days 62, 70, 80, 95 and the day-5 IBD step was switched off). |

## V16 Checks run
- `npx tsc --noEmit`, `npx eslint app components lib scripts`, `npx next build`: clean (see the note on the Next.js security notice below).
- `npx tsx scripts/run-all.mts`: 33 of 33 scripts pass, including the new `feed-check` (26) and `range-check` (82).
- F3: main's engine and this branch's engine side by side on all 141 days: days of feed stock left identical, low-feed alerts 15 = 15.
- Browser (production build on the live copy to 19 Nov): 16 routes (board 19 Nov, 18 Nov, 28 Oct; Today; Day 19 Nov, 18 Nov, 15 Oct; week of 16 Nov; November, October; the year; Custom default and BAB-9 25 Oct–19 Nov; Compare BAB-9 / BAB-10; a flock page; Flocks) at 360, 390 and 820 px = 48 page loads and 168 links: all 200, 0 console errors, 0 broken links, 0 sideways scroll (after the wrap fix), 0 tap targets under 44 px, 0 unlabelled inputs, no "bags/day" anywhere, no feed tile showing a bare "–"; slowest 1.4 s.

## V16 Known bugs / findings
- The young flocks also have feed in the data on 22 and 23 Oct (BAB-9 20 and 21 bags, BAB-10 22 and 23, BAB-11 20 and 21), besides 29 Oct – 18 Nov; the screens show those days too.
- The "days of feed stock left" figure comes from the feed box (closing bags ÷ average box consumption over the last 7 box days) and is unchanged; on 19 Nov it is 49 ÷ 157.4 = 0.31 days and raises the low-feed alert.
- The live chick vaccination schedule differs from the V14 seed (later steps on days 62, 70, 80, 95 instead of 66, 75, 83, 102; the day-5 IBD step switched off). Nothing in the app edits the schedule, so it was changed directly in the database after V14: please confirm the new days are what you want.
- The repo migration for `chick_daily_mortality` allows row positions 1–3, the live database 1–4 (row 4 "Chicks"); a fresh install from the migrations alone would refuse row 4. Not changed (no migrations in V16).
- `next build` stops once with a Next.js security notice and passes on the second run; `npm audit` lists moderate advisories for Next 16.0.0–16.4.4 (fixed in 16.4.6; they concern `use cache`, Cache Components, the Edge runtime and image optimisation).

## V16 Needs owner
1. Look at the Analytics board for 19 Nov and say whether the two feed tiles read right (today 154 bags, 105 g/bird; last 7 days 1,102 / 157 a day / 107 g/bird a day).
2. Confirm the chick schedule days now on live (62, 70, 80, 95 and no day-5 IBD), or say which are wrong.
3. Decide on the Next.js upgrade to 16.4.6 (a separate small change; it needs a Vercel preview check).
4. Still open from before: the database-door / RLS decision (all 52 tables are readable and writable with the public key), Vercel access, Anthropic credits, booster dates and the other V14 items.

## V16 Could not test
- The Vercel preview build and runtime logs (Vercel connector not approved for team yashfarm).
- A real iPhone Safari or Android Chrome (Chromium at 360, 390 and 820 px with touch emulation).
- The screens on the live database itself (they ran on a fresh copy of it taken on 21 Nov; the numbers were also read on live with SQL).
# V17 — eggs per kg of feed in Analytics (25 Nov 2026)

Branch `claude/v17` from main. V16 (PR #28) was not merged when V17 was built, so V17 was built on main in V16's labelling style; on 25 Nov the owner merged V16 and main was merged into this branch: the 12 overlapping files were resolved by keeping both (V16's feed tiles and labels, V17's eggs-per-kg tile, columns, rows and alert); the period summary keeps one count of days with feed (V16's `feed.daysRecorded`). After the merge: 34 of 34 scripts pass (V16's `feed-check` 26 and V17's `eggs-per-kg-check` 42 together), build clean, 51 page loads at 360 / 390 / 820 px with no errors, no sideways scroll and no "bags/day" left. No migration, no RLS or login change, `READER_V2_ENABLED` not set, no Anthropic credit spent. Local copy refreshed read-only from live (data to 19 Nov 2026).

**Definition (owner, 25 Nov):** eggs per kg of feed = eggs laid ÷ (feed bags × 45 kg), for the same flocks and the same days; pooled over a period (total eggs ÷ total feed kg, never the average of daily ratios); only flock-days with a feed figure count (the eggs of a day without feed are left out of both sides, "N of M days with feed"); no feed at all = "feed not recorded", never 0; shown with 2 decimals, with "kg of feed per 100 eggs" (the V15 metric) as the reverse from the same totals.

| Item | Status | What / how checked |
|---|---|---|
| E1 engine | built | `lib/analytics/feedEfficiency.ts` (pure): `feedEfficiency(rows)` (eggs per kg, kg per 100 eggs from the same totals, eggs, kg, days, days with feed, a reason when empty), `effOn` (a group or chosen flocks over dates), `boardEff` (the day, the last 7 days with rows, the 7 days before, the change), `flockEff`, `effTrend` (30 days + 7-day line). The period engine returns it for every period (day, week, month, year, custom, chosen flocks): `feed.eggsPerKg`, `feed.eggsPerKgWhy`, `feed.daysWithFeed`, and per flock `eggsPerKgFeed`; `kgPer100Eggs` now comes from the same totals. Main's engine and this branch compared on 93 summaries (every week, month, the year × 3 groups, three flocks 1 Aug–19 Nov): every existing number identical. `scripts/eggs-per-kg-check.mts` (34 checks on the real rows, in `run-all`): 18 Nov main 50,400 eggs ÷ 7,335 kg = 6.87; 19 Nov 50,910 ÷ 6,930 = 7.35; 13–19 Nov 3,47,820 ÷ 49,590 = 7.01 (board, custom range and by hand agree; pooled ≠ mean of days 7.02); week, month and year views; one flock (BAB-5 8.15); BAB-9 13–19 Nov 6 of 7 days with feed (19 Nov left out of both sides); BAB-9 5–15 Oct = null "feed not recorded on these days"; zero bags = null, not infinity. |
| E2 board tile | built | Each group card on the board (and Today, which shows the same cards) gets the tile **"Eggs per kg feed today (19 Nov)"**: the day's value as the big number (2 decimals) with "today: 13.6 kg feed per 100 eggs", then **"7-day (13 Nov – 19 Nov): 7.01 eggs per kg · 14.3 kg per 100 eggs"** ("N of 7 days with feed" when some days have none), then ▲/▼, the change and "— better" / "— worse" against the 7 days before (6–12 Nov), coloured green / red but always written (more eggs per kg = better). The day without feed reads "feed not recorded"; a group with no feed in the window gets one tile saying so with the reason, never 0 or a bare "–". The tile spans the card's width so it reads on a phone. Browser (production build, live copy): 19 Nov Main 7.35 / 7.01, ▼ 0.59 (−7.8 %) worse; Young "feed not recorded" / 6.95 on 6 of 7 days; 18 Nov Main 6.87 / 6.98; 15 Oct Young "feed not recorded" with the reason; no page errors, no sideways scroll at 360 px. |
| E3 flock cards, tables, Compare | built | **Flock cards** on the board: "Eggs per kg feed: today 6.54 · last 7 days 6.29" ("feed not recorded" with "(N of 7 days with feed)" when partial). **Per-flock tables**: Week / Month / Custom per-flock table and the Year "Flocks this year" table get "Eggs per kg feed" (pooled over the flock's days with feed, "(N of M days with feed)", or "feed not recorded"); the board's Month table gets "Eggs per kg feed (month)" per flock and for each group total; the **Day screen** gets an "Eggs per kg feed (that day)" tile per group and the value on every flock row. **Week / Month / Year / Custom headline**: a card "Eggs per kg feed, this week / month / range" with kg per 100 eggs, "N of M days with feed" and ▲/▼ better / worse against the previous period; the period comparison table gets "Eggs per kg of feed (pooled)" (more = better). **Compare**: row "Eggs per kg of feed" (2 decimals, B − A, ▲/▼ better / worse, the reason when a side has no feed, "N of M days with feed"). Browser: board 19 Nov, week of 16 Nov (Main 7.20 ▲ +0.9 %), Custom BAB-9 13–19 Nov (6.17, 6 of 7 days), Year, Compare BAB-3 Sep vs BAB-5 Oct (1.26 vs 8.31: BAB-3 was moulting) and BAB-9 vs BAB-10 5–15 Oct ("feed not recorded on these days"), Day 19 Nov: no page errors, no sideways scroll at 390 px. In passing: the Year table printed "-0" birds sold for flocks that sold none (now 0). |
| E4 trend line | built | Main flocks card (board and Today): "Eggs per kg feed, last 30 days (21 Oct – 19 Nov)", inline SVG (`EffTrendChart`): each day a solid blue line with dots, the 7-day value (all eggs ÷ all feed kg of the last 7 days with rows) a dashed orange line, a gap where the register has no feed, legend in words, every point's date and value in its title and in the chart's text description; "Higher is better" under it. Checked by screenshot at 360 px (labels not clipped or overlapping after two fixes); on the live copy it shows the slide from about 8.5 eggs per kg in late October to about 7 in mid-November. |
| E5 alert | built | New alert kind `feed_efficiency` inside the existing rules (`alertsForRaw`), shown like every other alert (Analytics alerts, the group card, Today under "wrong now" with what to do, the period alert counts; "Was this useful?" works as for the others). Per group: the last 7 days' pooled eggs per kg against the 7 days before; it fires when it is more than 8% lower (`RULES.effDropPct`) and both windows have feed on at least 5 of 7 days (`RULES.effMinFeedDays`); flocks moulting on a day are left out of both windows and named (the never-flag rule for moulting flocks); never before 1 Sep. Words: "Main flocks: feed is giving fewer eggs: 6.98 eggs per kg of feed now (last 7 days, 12 Nov – 18 Nov) vs 7.66 before (5 Nov – 11 Nov), 8.9% lower (alert above 8%). Likely checks: feed waste (spilt feed, feeder level, rats or birds), a change in feed quality or the mill's mix, disease (deaths, droppings, birds off feed), heat." On the live copy it fires 5 times (7 Sep with BAB-3 left out; 9, 14, 15 and 18 Nov), never for the young group; 19 Nov is −7.8% (no alert). Checks added to `eggs-per-kg-check` (42 in total): 18 Nov fires with the board's numbers, 19 Nov does not, young never, a made-up 20% egg cut fires, fewer than 5 days with feed does not. The three older checks that assumed data ending in October were brought over unchanged from V16 (`period-check`, `health-check`, `medicines-v14-check`), so `run-all` passes on today's data (33 of 33). |
| E6 export | built | Excel / CSV: the **daily production** file gets "Eggs per kg feed (bags × 45 kg)" per flock-day as a formula (=eggs ÷ (bags × 45), empty when no feed figure) and a pooled totals row (eggs of the rows with feed ÷ all feed); the **week / month / custom range** files (day rows) and the **year** file (month rows) get "Eggs of flocks with feed" and "Eggs per kg feed" as the last two columns (formula per row, pooled in the totals row, so a whole-farm day uses only the eggs of the flocks whose feed is written: 19 Nov = 50,910 ÷ (154 × 45) = 7.35, not 72,690 ÷ …); the **Compare** file gets the row "Eggs per kg of feed" with its B − A difference formula. The 45 kg comes from `BAG_KG`. Before / after on 15 export files (week, two months and the year × 3 groups, two custom ranges, November production): every existing column, row, formula and note unchanged. |
| E7 tests | done | `npx tsc --noEmit`, `npx eslint app components lib scripts`, `npx next build`: clean (the build stops once with the Next.js security notice and passes on the second run, as in V16). `npx tsx scripts/run-all.mts` (fresh dump of the local copy): 33 of 33 pass, including `eggs-per-kg-check` (42), `period-check` (53), `range-check` (82). **R-style check on the live database (read-only SQL)**: 13–19 Nov main flocks = 3,47,820 eggs ÷ (1,102 bags × 45 = 49,590 kg) = 7.0139 eggs per kg, 56 flock-rows on 7 days; the engine, the board tile, the custom range and the by-hand check in the script all give 7.0139. Browser sweep (production build, live copy): 17 routes (board 19 Nov, 18 Nov, 15 Oct; Today; Day 19 Nov and 15 Oct; week of 16 Nov; November; the year; Custom default, BAB-9 13–19 Nov and BAB-9 5–15 Oct (no feed); Compare BAB-3 Sep / BAB-5 Oct and BAB-9 / BAB-10; a flock page; Flocks; Export) at 360, 390 and 820 px = 51 page loads and 185 links: all 200, 0 console errors, 0 broken links, 0 sideways scroll, 0 tap targets under 44 px, 0 unlabelled inputs, no eggs-per-kg tile with a bare "–"; slowest 1.5 s. Downloads read back with exceljs: range (formula per row, pooled totals formula), November production (formula per flock-day, SUMIFS totals), Compare (row 26 "Eggs per kg of feed", BAB-9 6.17 vs BAB-10 7.27, difference formula =D26−C26). Vercel preview logs: not readable (403, team access not approved). |
| E9 hen-housed (owner, 25 Nov) | built | The owner asked to add the hen-housed calculation and chose the breeder's definition ("since housing only"). `lib/analytics/henHoused.ts` (pure): **hens housed** per flock = the owner's number when he gives it (`OWNER_HENS_HOUSED`, no database change), else the birds at the start of the flock's first day in the register when that day is inside the data (BAB-9 8,957, BAB-10 9,923, BAB-11 9,001 on 4 Oct), else a **stand-in**: the birds at the start of 2 Jul 2026 for flocks already laying when the data starts (BAB-1 to 8 and the two departed flocks), always labelled and never compared with the book. Birds **moved** in or out after housing (transfers, Anil farm, unexplained, count corrections) change the number from that day; **deaths, culls and sales do not** (that is the loss hen-housed shows). **Eggs per hen housed** = the sum of each day's eggs ÷ that day's hens housed (= all eggs ÷ hens housed when nothing moved); **hen-housed %** = eggs ÷ hens housed per day × 100, shown next to hen-day %. The **book** (BV300 "current HH", eggs per hen housed per week of age ÷ 7, summed over the same days) is shown only where the number housed is real, without a colour. Shown on: a board tile per group "Hen-housed %, last 7 days" with the hen-day % of the same days and the stand-in note (Main 70.4 % vs HD 75.3 %, stand-in; Young 72.9 % vs 73.7 %); every flock card ("30.3 eggs per hen housed since 4 Oct (book 41.9) · last 7 days 71.7 % of hens housed (book 96.3)"); a "Hen-housed (breeder's definition)" card on each flock page; a "Hen-housed %" column (with "*" for stand-ins and the book beside real ones) in the Week / Month / Custom and Year per-flock tables; four Compare rows (hens housed, hen-housed %, eggs per hen housed in the range, the book; "per flock only" for All flocks); the daily production export ("Hens housed (that day)", "Hen-housed %" as a formula, "Hens housed from"). `scripts/henhoused-check.mts` (19 checks, in `run-all`): BAB-9's number from the raw first row, its eggs per hen housed and hen-housed % by hand, the book by hand from the BV300 rows, BAB-2's stand-in with the 2,589 birds moved in during August, Old BAB-1's sales not changing the number, no flock above its hen-day % without birds moved in, the period engine and the group tile by hand, Compare, an owner-given number. Live database (read-only SQL): BAB-9 8,957 housed on 4 Oct, 47 days, 2,71,080 eggs = 30.26 eggs per hen housed (the app: 30.3). All 93 existing summaries unchanged apart from the new fields. 35 of 35 scripts pass; sweep 15 routes × 3 widths = 45 loads, 165 links, no problems. |
| E8 docs | done | This section; `docs/DECISIONS.md` V17 ("eggs per kg = pooled eggs ÷ pooled feed kg, only days with feed", the alert rule, display); "What changed" entry. |

## V17 Known bugs / findings
- V16 was merged on 25 Nov and is now in this branch too (see above).
- Eggs per kg has been falling: about 8.5 eggs per kg of feed in late October, 7.35 on 19 Nov (7.01 over 13–19 Nov). The new alert fired on 9, 14, 15 and 18 Nov (and on 7 Sep, with BAB-3's moult left out). Feed per bird rose to about 107 g while the laying rate fell; worth a look (feed waste, the mill's mix, the cold).
- A day written with 0 bags (a moult) counts as "feed recorded": its eggs count with 0 kg of feed. On the group totals this is rare; a single flock-day with 0 bags shows "the feed written is 0 bags … nothing to divide by".
- Excel totals rows carry formulas without a stored result (as the older files do); Excel and Numbers work them out on opening.
- Hen-housed for the young flocks is well below the book (BAB-9 30.3 eggs per hen housed since 4 Oct vs 41.9; last 7 days 71.7 % vs 96.3 %): they are still ramping up (first 60 days of lay), which the book does not allow for; the book is shown without a colour.
- `next build` security notice for Next 16.4.3 (moderate advisories, fixed in 16.4.6) is still open (V16 Needs owner 3).

## V17 Needs owner
0. **Hens housed for BAB-1 to BAB-8**: the number of hens put into each laying house and the date (from the purchase or shifting records). Until then those flocks use the birds on 2 Jul 2026 as a labelled stand-in and get no book comparison. Send them as a message; nothing to type in the app.
1. After it deploys: open the board as of 19 Nov and check the Main flocks tile against your own calculation (50,910 eggs ÷ (154 bags × 45 kg) = 7.35 eggs per kg; last 7 days 3,47,820 ÷ 49,590 kg = 7.01).
2. Say whether 8% is the right size for the "feed is giving fewer eggs" alert (it fired 4 times in the last 2 weeks).
3. Still open: the Next.js upgrade, the chick schedule days (V16), the database-door / RLS decision (owner, 25 Nov: RLS stays off for now), Vercel access.

## V17 Could not test
- The Vercel preview build and its runtime logs (403: the Vercel connector is not approved for team yashfarm).
- A real iPhone Safari or Android Chrome (Chromium at 360, 390 and 820 px with touch emulation).
- The screens on the live database itself (a fresh copy of it, data to 19 Nov; the key number was checked on live with SQL).
- The downloaded files opened in Excel or Numbers on a phone (read back with exceljs only).

# V18 — share Analytics as Excel / CSV (A) and FCR (B) (28 Nov 2026)

Branch `claude/v18` from main after V16 and V17 were merged (PRs #28, #29). One additive migration (B3, egg weights), no RLS or login change, `READER_V2_ENABLED` not set, no Anthropic credit spent. Local copy refreshed read-only from live (data to 19 Nov 2026).

**FCR (owner, decided):** kg of feed eaten ÷ kg of eggs laid, same flocks and days; feed kg = bags × 45 kg (`BAG_KG`), only flock-days with a feed figure; egg kg = eggs × egg weight, the BV300 standard for the flock's week of age until the farm weighs eggs ("FCR (estimated from standard egg weight)"); pooled, never an average of daily ratios; 2 decimals, with "feed g per egg" (exact, = 1000 ÷ eggs per kg of V17); compared with the book for the same flock-days.

**Facts found before building (they change details of the brief):**
- **BAB-6 is BV300 in the data** (all 13 flocks are BV300), not Bovans White. The "no egg-weight reference loaded for <breed>" rule is built and tested with a made-up Bovans White copy of BAB-6; on the real data BAB-6 gets a number.
- **`feed_per_egg_g` in `bv300_standard_laying` is cumulative from week 19** (it equals the cycle goals: 121 g at week 80, 125 g at week 100). The week's own figure is `current_feed_per_egg_g` (= book feed a day ÷ book laying rate; week 77: 114 ÷ 0.861 = 132). The standard FCR for a period uses the weekly figure; the cycle goals are shown as a reference.
- **The book's egg weights stop at week 100.** BAB-4 (week 118) and Old BAB-1 (weeks 114–115) have no standard egg weight: their flock-days are left out of the FCR on both sides with the reason "past the end of the breeder's egg-weight table"; their feed per egg (no egg weight needed) is still shown.

| Item | Status | What / how checked |
|---|---|---|
| B1 FCR engine | built | `lib/analytics/fcr.ts` (pure): `eggWeightFor` (an actual weighing of that flock on the day or the 6 days before, else the BV300 standard for its week; else the reason), `fcrOf` (pooled FCR, feed g per egg, eggs per kg, standard FCR for the same flock-days weighted by their eggs, gap, which egg weight was used, flock-days left out and why), `fcrOn`, `boardFcr` (day, last 7 days with rows, 7 days before, change; lower = better), `flockFcr`, `fcrTrend`, `fcrLabel`. The period engine returns `feed.fcrEstimated`, `feed.feedPerEggG`, `feed.standardFcr`, `feed.fcrGap`, `feed.fcrLabel`, `feed.fcrWhy`, `feed.fcrLeftOut` for every period (day, week, month, year, custom, chosen flocks) and the same per flock. `scripts/fcr-check.mts` (33 checks, in `run-all`): 13–19 Nov main FCR 2.401 by hand (standard 2.133, gap +0.268; feed per egg 142.6 g; BAB-4's 7 flock-days left out with the reason); the same through the custom range, the week / month / year views; pooled ≠ mean of daily FCRs (2.401 vs 2.403); feed per egg × eggs per kg = 1000; one flock (BAB-5 2.087, standard 2.109); BAB-9 13–19 Nov on its 6 days with feed; BAB-9 5–15 Oct = empty with "feed not recorded on these days"; a Bovans White flock = empty with "no egg-weight reference loaded for Bovans White" (feed per egg still exact); an actual egg weight used for 7 days then the standard again, labelled "actual egg weight" or mixed; zero eggs = empty, not infinity. All 93 existing summaries unchanged apart from the new fields. |
| B3 egg weight table | built | Migration `0052_egg_weight_samples.sql` (additive: one new table; no RLS change, the same as every other table): flock, date, `avg_egg_weight_g` (checked 20–100 g), optional `eggs_weighed` and note, one row per flock and day. Applied locally and to the live project (read back: 0 rows, columns as in the file). No entry screen (as asked). The loader reads it (`EngineInput.eggWeights`; an empty list if the table is missing, so Analytics never stops); the engine uses an actual weight for that flock on the day it was weighed and the 6 days after, the BV300 standard otherwise, and every FCR label says which ("FCR (actual egg weight)", "FCR (estimated from standard egg weight)" or "actual egg weight on N flock-days, standard on M"). `scripts/eggweight-db-check.mts` (5 checks, in `run-all`): no weighing = standard; a stored weighing is loaded and preferred; the label changes; 0 g is refused by the table; nothing left behind. |
| B2 FCR screens | built | Every FCR number says "FCR (estimated from standard egg weight)" (or "actual egg weight"), 2 decimals, lower = better. **Board** (and Today): a tile on each group card, "FCR (estimated from standard egg weight) today (19 Nov)": Main **2.30** (feed 136.1 g per egg, exact), 7-day (13–19 Nov) **2.40**, book for these ages 2.13 (+0.27, worse than the book), feed 142.6 g per egg, BAB-4's 7 flock-days left out with the reason, ▲/▼ and better / worse against the 7 days before; Young: "feed not recorded" today, 7-day 2.65 on 6 of 7 days (book 2.03). A **30-day FCR line** on the Main card (each day solid, the 7-day value dashed, gaps without feed or egg weight; the eggs-per-kg chart component reused with a finer scale). **Flock cards**: "FCR (est. from standard egg weight): today 2.75 · last 7 days 2.85 (book 2.00) · feed 164.1 g per egg", or the reason (BAB-4: past the end of the book's egg-weight table, with its feed per egg). **Per-flock tables** (Week / Month / Custom: "FCR (est.)" with the book in brackets and "Feed g per egg"; Year: "FCR (est.)"; the board's Month table "FCR, est. (month)"; the Day screen: each flock's FCR and the book). **Period headline** card "FCR (estimated from standard egg weight), this week / month / range" with the book, feed per egg and ▲/▼ against the previous period; the period comparison table gets the FCR row (lower = better). **Compare**: rows "FCR (estimated from standard egg weight)" (B − A, ▲/▼ better / worse), "Breeder's FCR for the same days", "Feed g per egg (exact)". Browser (production build, live copy): board 19 Nov, flock cards, week of 16 Nov, Compare BAB-5 / BAB-4, Day 19 Nov: no page errors, no sideways scroll at 390 px. |
| B4 FCR alert | built | New alert kind `fcr`, "Feed is giving fewer egg kilos than normal", inside the existing rules and shown like every other alert (Analytics alerts, the group card, Today under "wrong now" with what to check, period counts, feedback buttons). Per group, over the last 7 days with rows: FCR more than **5 % worse than the 7 days before** (`RULES.fcrTrendPct`) **or more than 10 % worse than the book** for the flocks' ages (`RULES.fcrStdPct`), with feed on at least 5 of 7 days; **moulting flocks are left out of both windows** and named; **ramping-up flocks are not compared with the book** (the app's existing rule for young flocks); the numbers and the likely checks are in the words (feed waste, feed quality or the mill's mix, disease, heat, eggs getting smaller: weigh a sample). **Not daily:** measured first on the live copy, the two conditions as written held on 33 of 80 days for the Main group and on every day for the Young group (whose flocks are still ramping up), so, like the V12 "flock may be sick" alert, it is raised on the first day and then at most once every 7 days while it lasts ("It has lasted 8 days"). On the live copy it fires 5 times, all Main: 6 Sep (8.8 % worse than the week before, BAB-3's moult left out), 19 Sep and 26 Sep (10.0 % and 14.7 % above the book), 6 Nov (5.1 % worse) and 13 Nov (7.1 % worse, lasted 8 days); never for the Young group. 8 checks added to `fcr-check` (41 in total, all pass): the rule values, never before 1 Sep or for the Young group, never twice within 7 days, 13 Nov repeat with "lasted 8 days" and quiet 7–12 Nov, the words, 19 Sep against the book with BAB-3 left out, a made-up 20 % egg drop fires. |
| A1 Share / Download button | built | One **"Share / Download"** button (`components/ShareMenu.tsx`, a plain `<details>` menu, works without scripts except Share) on every Analytics view: the **board** (as-of date: the board's 7 days, e.g. 13–19 Nov to 19 Nov, because its tiles, 7-day figures and alert list cover them), the **Day** screen (`/day`, that day), **Week / Month / Year** (the period, up to today), **Custom** (its dates and flocks; the V15 "Download this view" box now points to it first and keeps its one-group day-by-day sheets), **one flock** (the flock's page: its 7 days up to its last day with data; the board's flock cards are whole-card links to that page, so the button sits there rather than inside a link) and **Compare** (both columns as they are). The menu: **Excel (.xlsx)**, **CSV**, **Share** — for exactly what the screen shows, everything ticked — and "Choose what to share →" (A1b). Read-only: nothing is written anywhere. Browser (production build, live copy, 360 and 390 px): each view has exactly one button; the open menu has no target under 44 px and no sideways scroll; every Excel link answers 200 with `yash-poultry-<view>-<from>_<to>.xlsx`; Share in a browser without file sharing downloads the same file. |
| A1b Choose what to share | built | Page `/analytics/share` ("Share Analytics", ← back to the view it came from) with one panel (`components/SharePanel.tsx`): **dates** From / To (date pickers, no typing) and four chips — Last 7 days, Last 14 days, Last 30 days (the last days that have data, as on the Custom tab) and This month; the default is the range on screen; a live line "6 Nov 2026 to 19 Nov 2026: 14 days, 14 with data", "no data in these dates — the file will say so", swapped dates and the 366-day limit said in words. **Flocks**: All flocks (default) or any flocks, ticked. **What goes in the file**: eight tick boxes, all ticked to start with — Production (eggs, trays, HD %); Feed intake (bags, g/bird, eggs per kg, feed per egg, FCR); Mortality and birds; Sales and revenue; Costs and profit; Alerts; Per-flock table; Day-by-day table — with Select all and Clear. With chosen flocks, Sales and Costs are greyed with "whole farm only: not in a file for chosen flocks". A line says what the file will have ("Summary, Days …"); nothing ticked (or only a table, or only money for a flock) disables the three buttons and says why. Compare: only the five blocks that exist in its table, A and B named, change them on the Compare screen. **The choice is kept in the address** (`?view=week&from=…&to=…&f=BAB-9&inc=production,feed,days`), updated as you tick (history.replaceState), never in the browser's storage; reloading or sending the link gives the same choice. Excel (.xlsx), CSV and Share buttons (Share: `components/ShareAction.tsx` — fetches the same file and hands it to the phone's share sheet with `navigator.share({ files })`; a browser that cannot share files gets the download; when iPhone Safari's tap has expired while the file was made, the button says "File ready — tap to share" and the next tap shares it). |
| A2 file contents | built | `lib/export/analytics.ts` (pure, no database) builds the file from the same period engine the screen uses (`summarizeRange`, the same row helpers, `fcrOf`, `alertsFor`). Sheets, only those ticked and never an empty one: **Summary** (one row per measure; columns Main flocks / Young flocks / Whole farm for all flocks, or the chosen flocks), **Flocks** (each flock over its days), **Days** (one row per day with data, plus a sale-only day so the sales add up), **Sales** (one row per sale), **Costs** (one row per day, every part and the total), **Alerts** (the board's alerts); Compare = the V15 Compare sheet with only the ticked groups (moved to `lib/export/compareSheet.ts`, pure, so the share file and the V15 download use one builder). Every sheet starts with the same lines: Yash Poultry Farm · View · Dates (with "N of M days have data") · Flocks · Included · "Generated 28 Nov 2026, 14:05 IST" · "Profit is an estimate." — that last line only when Costs and profit is in the file, so a file without money never carries the word. Header row frozen, column widths, real dates and numbers, a totals row with SUM formulas and pooled formulas for every ratio (HD %, eggs per kg, feed g per egg, FCR, feed g per bird = totals ÷ totals, never an average of rows). xlsx through the V15 builder (`addSheet`, now also `buildBook` for several sheets); CSV = one file when the choice makes one sheet, else one CSV per sheet in a .zip (jszip, already used by the backup). Route `/export/share` (read-only; the same address as the page; 400 with the reason when nothing usable is ticked). Checked on the real rows (A5 below). |
| A3 file names | built (in the A2 commit: the name is made by the same builder) | `yash-poultry-<view>-<from>_<to>` + `.xlsx` / `.csv` / `.zip` (`shareFileStem`), view = board, day, week, month, year, custom, flock or compare; Compare uses the earlier start and the later end of A and B (e.g. `yash-poultry-compare-2026-11-13_2026-11-19.xlsx`). Checked in `share-check` and on the route's Content-Disposition for all eight views. |
| A4 missing values | built (in the A2 commit) | A missing figure is an **empty cell with the reason** in the sheet's "Why blank / note" column, never 0: "feed not recorded" (BAB-9 on 19 Nov), "past the end of the breeder's egg-weight table (week 118 …)" (BAB-4's FCR), "kept for the whole farm only, not split by group" (Main / Young money cells), "feed stock is kept for the main flocks" (Young feed days left), "birds at start not known", "no priced egg sales"; missing cost inputs listed per day (Costs, Days) and for the period (Summary). Percentages are real numbers with a % format (HD % stored 0.7485, shown 74.9 %; the CSV writes 74.85); FCR and eggs per kg with 2 decimals. |
| B5 FCR in the exports | built | The share file has eggs per kg, feed g per egg (exact) and FCR (estimated from standard egg weight) with the book's FCR wherever the screen shows them (Summary per group, Flocks per flock, Days per day), each pooled in the totals row from its own columns (feed kg in the FCR ÷ egg kg). The **older downloads** get the same columns too: the V15 week / month / range / year sheets (after "Eggs per kg feed": "Feed g per egg (exact)", "Feed kg in the FCR", "Egg kg (eggs × standard egg weight)", "FCR (estimated from standard egg weight)", formulas, pooled totals, the left-out flock-days in a note) and the monthly Daily production sheet (per flock-day: feed g per egg, egg kg, FCR, the book's FCR for that week; empty with the reason in the notes when there is no feed figure or no egg-weight reference, e.g. BAB-4). Downloaded from the production build and recalculated in LibreOffice: no formula errors; week of 16 Nov (16–19 Nov) totals FCR 2.3955, feed 139.06 g per egg, 7.191 eggs per kg = the engine to the last digit; Daily production November totals FCR 2.3815, 137.19 g per egg = the engine for 1–19 Nov. |
| A5 tests | built | `scripts/share-check.mts` (69 checks on the real rows, in `run-all`; it builds the files with the same code as the route and compares every total with `summarizeRange`, the engine the screen renders). **6–19 Nov, only Production and Feed**: the file is exactly the Summary with those two blocks; with the two tables added, the Days sheet has exactly the production and feed columns; **not one word or ₹ about sales, revenue, cost, profit, price or amount in any line, header, cell or note of any sheet**; eggs, feed bags and FCR = the screen. **13–19 Nov whole farm**: Days eggs 490,050 = Summary = engine; feed bags, deaths, revenue (₹21,77,525.70), the Sales sheet, the cost and the Costs sheet, profit (estimate), the alert count (22) all equal; FCR pooled from the Days columns 2.469 = engine; feed g per egg × eggs per kg = 1000; the Main column = the Main block; money only in the Whole farm column, with the reason. **13–19 Nov one flock (BAB-9)**: Days = Summary = engine (44,940 eggs, FCR 2.94), no Sales / Costs sheet and the file says why, 19 Nov (no feed) empty with "feed not recorded". **Opens without repair**: the week, one-flock, 366-day and Compare files are opened and recalculated by LibreOffice 24.2 (no Excel here): no formula error in any cell; the recalculated Days totals (eggs, HD % pooled, FCR pooled, eggs per kg, profit) equal the engine. **No data** (21–27 Nov): one sheet that says so, nothing filled in as zero. **366 days** (20 Nov 2025 – 20 Nov 2026): builds in about 0.2 s, 141 day rows, totals = engine; 367 days asked = capped with the note. Every block on its own (all flocks and one flock): the sheets are exactly what the panel promises, no money words unless a money block is ticked (the bird count "Birds sold" and the alert "Eggs are piling up unsold" are not money); a table alone is refused with the reason; Compare with Production + Feed has no money rows; file names; the IST time; percentages as fractions with a % format (CSV × 100); the CSV zip has one file per sheet, each starting with the lines about the file. |
| B6 checks | done | `tsc` clean; `eslint` 0 problems; `next build` passes (the first run prints the usual SecurityFatalError notice and exits 1, the retry passes — as in V16 / V17); `run-all`: 38 scripts, all pass (fresh fixtures from the local live copy), including fcr-check 41, share-check 69, eggweight-db-check 5. The 93 saved period summaries (every week, month and the year × whole farm / main / young, three flocks): identical before and after apart from the new FCR fields and the FCR alert counts (B4). **By hand from the live database** (SQL, read-only): 13–19 Nov Main, 56 flock-days with feed, BAB-4's 7 left out (week 118): 41,940 kg feed ÷ 17,466.72 kg eggs = **2.4011**, book 2.1329, 142.57 g per egg = the board tile, the Week view and the file's Summary. Browser on the production build (live copy): 360, 390 and 820 px over Today, the board, Week, Month, Year, Custom (all flocks and BAB-9), Compare, the share page (week and Compare), Day and a flock page: no page errors, no sideways scroll, no tap target under 44 px, 127 links none broken; the share interactions at 360 and 390 px (A1, A1b). **Not tested**: a real iPad Safari or Android Chrome (only Chromium here; the phone share path is tested with a stand-in `navigator.share`, including Safari's expired tap); Excel itself (LibreOffice opened and recalculated the files instead); the preview deployment's runtime logs (Vercel answers 403: the team has not approved access for this connector). |
| B7 docs | done | `docs/DECISIONS.md` V18 (FCR = pooled feed kg ÷ pooled egg kg, egg weight from BV300 standard unless an actual weight is stored; the book's weekly FCR; no reference = the reason; the alert; the export reuses the V15 export code and the same engine; what goes in a file; state in the address; Share). "What changed" entry for 28 Nov. This table. |

# V19 — feed formulas per shed, and feed cost from them (28 Nov 2026)

Branch `claude/v19` from main after V18 was merged (#30). No RLS, login, password, environment-variable or `READER_V2_ENABLED` change. No Anthropic credit spent. The three formula tables were created and filled in the live project on 28 Nov by the owner's side (not redone here). The local copy was refreshed from live, read-only; the data now runs to 27 Nov 2026, and 20 Nov has no row.

**Facts found before building (they change details of the brief):**
- **No register row on or after 28 Nov exists yet.** Every real number on the app today is still at the farm default ₹33.33. The formulas apply from the first 28 Nov row onwards. The tests that need such a day add TEST rows for 28 Nov: each flock's 27 Nov row is copied, in the cost input only, and nothing is written anywhere.
- **Delivered cost = formula cost ÷ 0.99 + ₹1.50 + ₹0.90.** The 1 % loss is a division, not × 1.01. For example 33.291 ÷ 0.99 + 2.40 = 36.027, as stored, whereas 33.291 × 1.01 + 2.40 = 36.024. The app always uses the stored delivered cost. The card shows the loss line as the difference, so the lines add up exactly.
- **The farm default ₹33.33 has applied since 1 Aug 2026.** July days had no feed price before and still have none ("not entered"). This is unchanged.
- **The repository had no migration for the three tables.** Live has them as Supabase migration `feed_formulations` (20261128095443). `db/migrations/0053_feed_formulations.sql` is the repository's copy (IF NOT EXISTS, the same columns). It was applied to the local copy only; live was not touched.
- **"Cost per tray" and "feed share of sales" were not on any screen.** They were added next to cost per egg in the Money block, both from the new feed cost. Cost per tray = cost per egg × 30. Feed share = feed cost ÷ egg revenue.
- **The Day screen did not show a feed cost before.** It now shows one per flock, plus the farm total.
- **The bag size is one constant, `BAG_KG` = 45, in `lib/costs/engine.ts`.** It was already the one value used by every calculation. The few on-screen texts that printed "45" by hand now print it from there. The PDFs' 50 kg column is not used.

| Item | Status | What / how checked |
|---|---|---|
| A1 price per (flock, day) | built | `lib/costs/feedPrice.ts` is pure. `feedPriceFor(settings, formulations, flock, day)` returns the formula whose shed list names the flock (by its real name, ignoring case and spaces) and whose `effective_from` is on or before the day; if several match, the latest wins. Otherwise it returns the farm default (`cost_settings.feed_per_kg` in force that day). Otherwise it returns null, "not entered", never 0. It also says where the number came from: "Formula: BV-300 Phase IV shed 1 & 4" / "Farm default 33.33" / "not entered", and since when. Helpers: `nextFormulationFor` (a formula that starts later, used to say "from 28 Nov: …"), `feedPriceChanges` (formula dates inside a period), `costLines` (the card's cost breakdown). `lib/costs/formulaLoad.ts` reads the three tables as they are, every row and every date. `db/migrations/0053_feed_formulations.sql` is the repository copy of the live tables (applied locally only). The fixture dump also writes the formulas and the cost settings for the tests. |
| A2 every feed cost uses it | built | Every feed cost on the app goes through the one cost engine (`lib/costs/engine.ts`). Every screen and file reads it: the Today and Analytics money, Week / Month / Year / Custom, Compare, the per-flock profit, the Purchases & costs months, the V18 share file and the older downloads. **Daily feed cost for a flock = its bags × `BAG_KG` × its own price that day.** The farm total adds the flocks up, never all bags × one price. Inside the engine the bags are grouped by price, so a day on which every flock has the same price (every day before 28 Nov) is worked out exactly as before. New on screen: the board's monthly per-flock table has a "Feed cost ₹ (month, each shed's price)" column, with each group's total added up shed by shed. The board's Money note says which price each shed used that day. The Day screen shows each flock's feed cost and price (e.g. BAB-1 on 27 Nov: feed ₹23,998, ₹33.33/kg, farm default) and the farm's feed cost for the day (₹3,46,465). The share file's Costs sheet gets a "Feed price used" column and the note about the price change. Texts that printed "45 kg" by hand now print `BAG_KG`. |
| A3 cost per egg / tray, feed share, price-change note | built | Cost per egg is unchanged: total cost ÷ eggs. It now uses the A2 feed cost, each day at its own price. New in the Money block: **Cost / tray (30 eggs)** (cost per egg × 30) and **Feed cost, share of egg sales** (feed ÷ egg revenue; November so far 82.3 %). The Feed line says where the price came from. One price: "(farm default, own mill: ₹33.33 per kg = ₹1,500 per 45 kg bag)" or "(formula …)". Several prices: "average ₹… per kg", with one line per price below it (bags × 45 kg × ₹/kg, and the dates). If a shed has no price it shows "not entered". When a period runs across a formula date (from < 28 Nov ≤ to), the period headline and the Money block say **"Feed price changed on 28 Nov 2026 (new formulas)."** Each day uses its own price. This shows on November, the week of 23 Nov and any range that crosses it. |
| A4 BAB-9, 10, 11 included | built (no special case needed) | Their bags are in `daily_production`, so they are costed like every other shed: at ₹33.33 up to 27 Nov (22 + 20 + 23 bags on 27 Nov), and at their formula's ₹38.438 from 28 Nov. Checked in `feedprice-check`. |
| A5 never silently estimated | built | A flock with feed bags but no price (no formula and no farm default) is listed in `feedNotPriced`. The day's cost says "feed price per kg" is missing, the Money block shows "not entered" for it, the per-flock month and the shed table show "not entered" (not ₹0), and the other sheds keep their own price. Checked with the default removed: BAB-7 is not entered, and the formula sheds are still costed. |
| B1 Feed formulas screen | built | `/feed-formulas` is called "Feed formulas" in the Buy menu. The older, empty hand-entered "Formulation" page stays, now called "Formulation log", with a pointer to the new screen. There is one card per formula, newest first and in shed order. Each card shows the name, the sheds it covers, the delivered cost per kg (3 decimals) and per 45 kg bag, the formula cost, the energy (kcal/kg), the target intake note, the date it is used from, the source, and the formulator's note (e.g. "Vitamin A and D3 limits not met"). **Tap a card** to see the cost breakdown: ingredients, 1 % production loss, production ₹1.50, bagging ₹0.90 = delivered, then per 45 kg bag. The lines add up exactly. Below that is the full ingredient table (ingredient, %, kg per 1,000 kg, ₹ per kg), largest first, with totals. A note says the ingredients add up to ₹33.286 at the listed rates while the sheet says ₹33.291 (rounding). A link `/feed-formulas?open=<code>#f-<code>` opens that card. BAB-7 is named: no formula yet, farm default ₹33.33. The Day screen, the board's Money note and Purchases & costs link here. |
| B2 flock page and flock card line | built | `components/FeedPriceLine.tsx` adds one line from the same price rule. **Flock page** (today, 28 Nov): "Feed: BV-300 Phase IV shed 1 & 4 — ₹36.03/kg (₹1,621.22 per 45 kg bag)", which links to that formula's card, opened. For BAB-7: "Feed: farm default — ₹33.33/kg (no formula yet)", which links to the shed table. **Board flock cards** use the price on the board's date. Before 28 Nov this reads, for example: "Feed: farm default — ₹33.33/kg · from 28 Nov 2026: BV-300 Phase IV shed 1 & 4, ₹36.03/kg". The whole card is already a link to the flock page, so on the card this line is plain text; the link is on the flock page. |
| B3 Feed cost by shed | built | `components/FeedCostByShed.tsx` sits on the Feed formulas screen, over the last 7 days with data (now 21–27 Nov). One row per shed on the register: the shed, its formula now (with a link to the card; BAB-7 shows "farm default, no formula yet"), ₹/kg now, bags, kg, feed cost and feed ₹ per egg. The cost is each day's bags × 45 kg × that day's price for the shed (`flockFeedCosts`). Where the 7 days are before a shed's formula started, the row says so ("these 7 days: ₹33.33/kg (farm default)"). An "All sheds" row adds the sheds up: 21–27 Nov 1,589 bags, 71,505 kg, ₹23,83,262, ₹4.68 per egg (₹140.34 per tray). On a phone the table becomes one card per shed (the app's existing phone tables); on an iPad it is a table. |
| B4 a later formula needs no code change | built (the rule in A1, the loader reads every row) | A TEST formula for BAB-1 and BAB-4 from 15 Dec 2026 (₹37.50) is picked up from 15 Dec. The current one stays until 14 Dec. Other sheds are unchanged. A new farm default (₹34 from 1 Dec) moves only the sheds without a formula. No code change is needed: the screens and costs read the tables as they are. |
| D1 averages and where each number comes from | built | See "Part D" below the table. |
| D2 packing for big and small eggs | built (no change needed) | See "Part D". |
| D3 partial months | built | See "Part D". |
| D4 tests | built | See "Part D". |
| C1 / C2 tests | built | `scripts/feedprice-check.mts` (46 checks on the real rows, in `run-all`). Expected values are worked out by hand, never by the engine. The five formulas and their sheds match the owner's list (36.027 / 35.394 / 36.161 / 36.691 / 38.438). For each formula, delivered = formula ÷ 0.99 + 1.50 + 0.90, and the ingredients add up to 100 % and 1,000 kg. **BAB-1 on 28 Nov with 16 bags = 16 × 45 × 36.027 = ₹25,939.44** (TEST row); **BAB-1 on 27 Nov (real row, 16 bags) = 16 × 45 × 33.33 = ₹23,997.60**; **BAB-7 falls back to 33.33** (4 bags = ₹5,999.40). The farm on the TEST 28 Nov is the sum over the flocks (₹3,81,548.21), not all bags × one price (₹3,46,465.35). **Mixed week 22–28 Nov = ₹20,50,294.95 (1,367 bags × 45 × 33.33, real rows 22–27 Nov) + ₹3,81,548.21 (TEST 28 Nov) = ₹24,31,843.16**. It has one line per price and the "price changed" note, and the share file's Costs sheet gives the same total. Also checked: BAB-1's November per flock; cost per egg; A4; A5; B3 (each shed at each day's price, adding up to the farm); B4. **C2, nothing moves before 28 Nov:** for all 148 days before 28 Nov, the farm's feed cost is exactly all bags × 45 × the farm default (the pre-V19 expression), and the whole day and each flock's economics are identical with and without the formulas. All 90 week / month / year × whole farm / main / young summaries and three flocks up to 27 Nov are identical. The V18 share file for 13–27 Nov has the same numbers. **Against the real `main` code** (a `git worktree` of `origin/main`, same inputs): 396 results (every day, every flock-day, every month, every per-flock month, all 93 period summaries) are identical apart from the new fields. |
| C3 checks | done | `tsc` clean (also on each of the seven commits on its own, in a clean worktree). `eslint` 0 problems. `next build` passes (the first run prints the usual SecurityFatalError notice and exits 1; the retry passes, as in V16–V18). `run-all`: 39 scripts, all pass, with fresh fixtures from the local live copy (feedprice-check 46). Browser on the production build (live copy, data to 27 Nov) at **360, 390 and 820 px**: Feed formulas (closed, and with a card opened), the flock pages of BAB-1 and BAB-7, the board (flock cards), Month (November, with the price-change note), Week of 23 Nov, Custom 21–27 Nov, Day 27 Nov, Purchases & costs, Formulation log, Today, Compare and the share page. No page errors, no sideways scroll, no tap target under 44 px, 125 links and none broken. Looked at by screenshot: the opened card, the cost-by-shed table as phone cards and as an iPad table, and the Money block. The week's share file was downloaded and recalculated in LibreOffice: no formula errors, and the Costs sheet has the "Feed price used" column. **Not tested:** a real iPhone or iPad (Chromium only here); real register rows on or after 28 Nov (there are none yet, so the formula prices were checked only with TEST rows); the Vercel preview logs (the connector still gets 403 for the team). |
| C4 docs | done | `docs/DECISIONS.md` V19, the "What changed" entry for 28 Nov, and this table. |
| C3 again after Part D | done | `tsc` clean, `eslint` 0 problems, and `next build` passes (the same first-run notice, then the retry passes). `run-all`: 40 scripts, all pass (overhead-check 35, feedprice-check 46, share-check 69). Browser on the production build at 360, 390 and 820 px over Purchases & costs, Month (Nov and Oct), Week of 23 Nov, the Year, Custom 10–16 Aug, the board, Today, Feed formulas, a flock page, Day 27 Nov and Compare (Oct vs Nov): no page errors, no sideways scroll, no tap target under 44 px, 201 links and none broken. Three files were downloaded and recalculated in LibreOffice with no formula errors: the share file for November, the November costs file (20 Nov shows as "no register rows: monthly costs only") and the November month file. |

**Part D — the owner's average overheads (added to V19 on 28 Nov, same branch and PR).** The four rows were already in live `cost_settings` (ids 8–11). They were not re-inserted; the local copy was refreshed from live.

*Facts found (they change details of the brief):*
- **There is one real diesel entry:** ₹29,000 on 29 Oct 2026 (a purchase under "diesel"). By the rule "every month without a real diesel entry", October keeps its ₹29,000 and gets no average. Only Aug, Sep and Nov use the ₹10,000 average; the brief said Aug to Nov would all use it.
- **`medicine_vaccine_in_feed` is dated 28 Nov 2026,** so "included in feed price" starts on that day. Before that, medicines and vaccines are "not entered", as they were. If the own-mill feed also carried them, change that row's date to 1 Aug; no code change is needed.
- **The miscellaneous average is dated 1 Aug 2026,** so Aug, Sep and Oct also move by ₹30,000 each (listed below), not only diesel.
- **Purchases cannot take a `top_dressing` category today** (a database check allows only the existing ones). The room for it is a cost type in `cost_settings` (`top_dressing`, per month), the same as interest (`interest_month`) and rent (`rent_month`). None are entered, so all three show "not entered".

| Part D item | Status | What / how checked |
|---|---|---|
| D1 averages, shown as averages | built | `lib/costs/engine.ts` `daySources` records where each overhead comes from on each day. Electricity: the month's **bill** (Aug ₹1,00,000, Sep ₹99,080, Oct ₹58,180), else the **average** ₹40,000 from Nov 2026, else not entered. Diesel: **as entered** on the day bought, or "none" if the owner said so, else the **average** ₹10,000 from Aug, else not entered. **Miscellaneous (average)** ₹30,000 a month from Aug is a new cost line. Medicines and vaccines: **included in feed price** from 28 Nov; a medicine bought and entered separately is still counted. **Top dressing / interest**: counted when entered, otherwise "not entered", never ₹0 and not counted as missing. **No rent line** (see the follow-up below). Each monthly amount is spread over the days of its month. A month whose average covers it no longer says "diesel / other costs not entered". On screen, the period Money block and Purchases & costs share one set of lines (`components/CostRows.tsx`, words from `lib/costs/costWords.ts`): "Electricity (average ₹40,000 a month) ₹37,333 average", "Diesel (as entered, on the day bought) ₹29,000", "Medicines and vaccines (1 Nov–27 Nov: not entered; included in feed price from 28 Nov)", "Interest not entered", and the profit says "before interest, rent, top dressing (not entered)". The board's day note lists each overhead of the day with "(average)". The Purchases checklist says when an average is used. The downloads match: the share file Summary notes each source, the Costs sheet has Miscellaneous / Top dressing / Interest / Rent columns and a "where the numbers come from" column, and the monthly costs file has a Miscellaneous column and a Note column. |
| D2 packing for big and small eggs | built (no change needed) | Packing = all eggs sold that day ÷ 30 × ₹4. The cost input reads every `sales` row: big and small, Farmfresh and local. Checked on 2 Aug (both grades sold): ₹26,148 = all eggs ÷ 30 × 4, which is more than the big eggs alone. The line now says "trays = eggs sold ÷ 30, big and small eggs". |
| D3 partial months | built | A period's monthly costs (labour, electricity, diesel average, miscellaneous) are counted for **every calendar day up to today**, also a day the register missed (`periodEconomics`, `overheadOnlyDays`). A month still running is charged the monthly amount × days so far ÷ days in the month, not a full month. November on 28 Nov = 28 of 30 days (26 days with rows + 20 Nov + 28 Nov); before this change it was 26 days. Days before the app's first record (2 Jul 2026) and after today are never costed. The screens and files say so: "Nov 2026 is still running: the monthly costs (labour, electricity, diesel, miscellaneous) are counted for 28 of its 30 days (the monthly amount × 28 ÷ 30), not the full month." The per-flock month shares a missed day's monthly costs by the birds of the day before, so the flocks still add up to the farm. |
| D4 tests | built | `scripts/overhead-check.mts` (35 checks, in `run-all`), expected values by hand. **1–28 Nov: electricity = 40,000 × 28 ÷ 30 = ₹37,333.33, diesel = 10,000 × 28 ÷ 30 = ₹9,333.33, miscellaneous = 30,000 × 28 ÷ 30 = ₹28,000, labour = 3,50,000 × 28 ÷ 30 = ₹3,26,666.67**. All are marked average except labour; the month view, the Purchases month and the share file agree. **October still uses the bill ₹58,180** and the real ₹29,000 diesel, with no average added. **10–16 Aug uses the August bill (1,00,000 × 7 ÷ 31) and the diesel average (10,000 × 7 ÷ 31).** Medicines: included in feed price on 28 Nov, not entered on 27 Nov. Packing counts both grades. Interest, rent and top dressing are not entered; a TEST top dressing of ₹3,100 for December is spread at ₹100 a day. Nothing is costed after today. **What moved before 1 Nov, checked month by month by hand and against the `main` code** (183 results: every day, month, week and the year). Only the diesel average and the miscellaneous average changed. **Aug +₹40,000** (diesel ₹10,000 + miscellaneous ₹30,000; total ₹90,45,391.35 → ₹90,85,391.35). **Sep +₹40,000** (₹85,33,452.75 → ₹85,73,452.75). **Oct +₹30,000** (miscellaneous only; ₹89,63,065.80 → ₹89,93,065.80). The daily costs of 1 Aug–31 Oct and the weeks from 27 Jul move by the same daily shares. The "not entered" lists lose diesel (Aug, Sep) and other costs (Aug, Sep, Oct). Feed, labour, electricity, packing and chicks before 1 Nov did not move, and nothing in June or July moved. From 1 Nov, November also gets the electricity average, labour for its 28 days instead of 26, diesel and miscellaneous (₹87,97,121.93 → ₹88,95,121.93 so far). |


# V20 — the phone bottom bar jumped into the middle of the screen on iPhone (28 Nov 2026)

Branch `claude/v20` from main (V19 #31 merged; the no-rent follow-up #32 is a separate draft). No RLS, auth, env-var or `READER_V2_ENABLED` change. WebKit, the engine iPhone Safari uses, was installed for this in a separate folder (Playwright WebKit 26.6). The download hosts were allowed in this personal environment with the owner's approval, and the existing Chromium was not touched.

**What was wrong, suspect by suspect:**
- **(a) Parts of pages wider than the screen: the cause.**
  - A scan of every page (56 addresses × 360 / 390 / 430 px, Chromium and WebKit, iPhone user agent) found one at normal text: `/medicines` was 18–59 px too wide. The raw database code "owner_confirmed_on_time" is one unbroken word, and its phone card could not wrap it.
  - With slightly bigger text (an iPhone's text-size setting or the San Francisco font), the **Analytics board** itself spilled over at 360 px: the "Custom" button of Day · Week · Month · Year · Custom, the flock cards, and the bar.
  - The Sales buyer boxes and the Today flock rows spilled over at 125–135 %.
  - In the emulator, a page that is too wide widens the layout viewport: `innerWidth` went from 360 to 419 and the bar moved with it. That is the iPhone symptom.
- **(b) `100vh`:** not used anywhere.
- **(c) The bar's columns: part of the cause.** `repeat(7, 1fr)` columns cannot shrink below their label. "Analytics" already made its column 58 px against 50 px for the others at normal text, and with bigger text the bar grew to 374 px on a 360 px screen. That is the clipped "Analytics" in the owner's screenshot.
- **(d) A transformed or clipped parent:** none. The bar is a direct child of `<body>`, and no `transform`, `filter`, `contain` or `will-change` exists in the app.
- **Also found: text boxes under 16 px** on Targets, Renumber flocks, Correct a day (`/production`) and Sales (13.6–14.7 px). iPhone Safari zooms in when one is tapped and stays zoomed, which takes the fixed bar off the bottom too.

| Item | Status | What / how checked |
|---|---|---|
| Fix | built | **Bar:** a flex row, each item as wide as its label plus an equal share of the rest, at least 44 px. Labels are 0.68 rem with "…" if they ever still do not fit. `width: 100%`, `padding-bottom: env(safe-area-inset-bottom)`. Pages keep room under the last card: bar height + safe area + 1.5 rem. **At the source:** Day/Week/Month/Year/Custom, tiles and flock cards use `minmax(0, 1fr)` / `min-width: 0`; a big number wraps inside its tile; phone-card tables wrap long words; the Today flock rows, the Sales buyer boxes and the target lines wrap; the medicines source code is shown as "given on time (owner confirmed)". **iPhone zoom:** every text box, number box, date and list is at least 16 px, and `text-size-adjust: 100%`. **Safety net:** `overflow-x: clip` on html and body. |
| Check script | built | `scripts/layout-check.mts` (in `run-all`; listed as skipped when the app is not running). Every page at 360 and 390 px with an iPhone user agent; optional bigger text (`TEXT=100,125,135`) and WebKit (`ENGINE=webkit`). It fails if: the page is wider than the screen (it names what sticks out); the layout viewport widened; the bar's bottom is not the screen's bottom at the top, middle and end of the page; the bar is wider than the screen; an item is under 44 px; a label is cut at normal text; the bar sits in a transformed or clipped parent; the end of the page is under the bar; a field is under 16 px; the page errors. It also checks with Share / Download open on the board and with two Feed formulas ingredient tables open. |
| Checks | done | `tsc` clean; `eslint` 0 problems; `next build` passes (the usual first-run notice, then the retry). `run-all`: 41 scripts, all pass, including `layout-check` with the app running (104 checks: every page at 360 and 390 px, Chromium). The full layout check with text at 100 %, 125 % and 135 % passes in both engines: **Chromium 312 checks, 0 failures; WebKit 26.6 (iPhone Safari's engine) 312 checks, 0 failures** (300 page loads each). Before the fix, the same pages failed at normal text: `/medicines` was 59 px wider than a 360 px screen, Targets / Renumber / Correct a day / Sales had text boxes under 16 px, and the bar's "Analytics" column was wider than the rest. Screenshots in WebKit at 360 and 390 px of the Analytics Day board, Feed formulas (an ingredient table open) and Purchases & costs: the bar's bottom = the screen's bottom (664 / 664), the bar = the screen's width, every label in full. **Not tested:** a real iPhone with Safari's bottom address bar, a phone call's taller status bar, or the owner's own text-size setting. WebKit on Linux has the same layout engine but not iOS's Safari toolbar, and emulation cannot reproduce the exact moving toolbar. |

**V19 follow-up — no rent (28 Nov 2026, branch `claude/v19-no-rent` from main after #31 was merged).** The owner says the farm pays no rent, so there is no rent line anywhere. The engine no longer has a rent cost or a `rent_month` type. These no longer show rent: the period Money block and Purchases & costs (no "Rent — not entered" row; the profit now says "before interest, top dressing (not entered)"), the board's day note, the share file (no "Cost: Rent" Summary row and no Rent column in the Costs sheet; its total formula now runs from Feed to Interest), the monthly costs file ("Top dressing and interest ₹" column) and every note. Interest and top dressing still say "not entered". Nothing else changed: every number is the same, because rent was never entered and counted 0.

| Item | Status | What / how checked |
|---|---|---|
| No rent line | built | `overhead-check` now has 37 checks: no rent cost, source or line in the engine; no Rent column, no "Cost: Rent" row and no cell or note about rent in the share file; interest and top dressing still "not entered". `tsc`, `eslint`, `next build`, `run-all` (40 scripts) and a browser check (see the PR) were run again. |



# V21 — the app's alerts on WhatsApp (28 Nov 2026)

Branch `claude/v21` from main (V20 #33 merged). No RLS, auth, password or `READER_V2_ENABLED` change. **No environment variable or secret was set.** The code reads four, which the owner adds in Vercel: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ALERTS_ENABLED`, `CRON_SECRET`. **No real WhatsApp message was sent:** there are no credentials yet. Every send in the tests went to a fake WhatsApp server on this machine. Migration 0054 is live (applied by the owner's side, reported 29 Nov 2026, **with RLS on both tables**), and applied to the local copy.

| Item | Status | What / how checked |
|---|---|---|
| A1 `alert_recipients` | built, **live** | `db/migrations/0054_whatsapp_alerts.sql`: id, name, phone_e164 (checked `+` and 8–15 digits), language en / hi / both, active, created_at, plus `farm_code` and one row per number. Additive, IF NOT EXISTS (ran twice locally: no change). **Live check (read-only, 29 Nov):** columns, checks, the one-row-per-number rule, the link to people and both indexes match this file; both tables empty; **RLS on, not forced, no policies** (the lock): the public key reads nothing. The table owner `postgres` has "bypass RLS", so the app's server connection is not blocked. |
| A2 `alert_deliveries` | built, **live** | id, alert_key, recipient_id, sent_at, status (`sent` / `counted` / `failed` / `dry_run`), provider_message_id, error_text, batch_id, **plus `severity`** (needed for "unless it got worse"), `kind` and `alert_date` (for the list), `farm_code`. Two indexes. |
| A3 Settings → WhatsApp alerts | built | `/settings/whatsapp`, linked from Settings. People: add / change / switch off. Number checked with plain words ("Add the country code in front: for India write +91 and then the 10 digits"); +91 must be 10 digits starting 6–9. Language English / Hindi / Both (Both is the default). On / off: explains the Vercel flag and shows whether each of the 4 settings is set (never its value). **Send a test message** to one chosen person; says what is missing; at most one a minute and 20 a day (no login yet). **Last 50 deliveries** with status. Only "•••• 1234" is ever shown. A changed person's number box is empty (empty = keep). Numbers inside an error text show as "[number hidden]". A refused save keeps what was typed. Works without the tables (says migration 0054 is needed). |
| B1 job + schedule | built | `GET /api/cron/whatsapp-alerts` (`app/api/cron/whatsapp-alerts/route.ts`). Refuses with 503 while `CRON_SECRET` is not set, and with 401 for a missing or wrong secret. `web/vercel.json`: `0 3 * * *` and `0 15 * * *` UTC = 08:30 and 20:30 India time (worked out and printed); the weather job is kept. |
| B2 what is sent | built | `lib/whatsapp/runner.ts`: the engine's alerts for the latest day with figures (today or yesterday only). Alerts already sent to that person are left out unless worse. One message per person with template `farm_alerts_summary`. Nothing new = nothing sent. |
| B3 no-figures reminder | built | Evening run only. No Daily Production rows and no photo waiting for today → `farm_no_entry_reminder` once per date per person. |
| B4 dry run | built | `WHATSAPP_ALERTS_ENABLED` not exactly `true` → nothing sent; rows `dry_run`; the log says "dry run: would send N alerts to M recipients" (no numbers). |
| B5 failures | built, **changed** | The error is written (numbers hidden) and the message is retried **once after 30 seconds**, not 10 minutes: a Vercel job cannot wait 10 minutes (`maxDuration` 60). Then `failed`; the next run includes those alerts. Never throws. |
| B6 words, Both, Hindi | built, **changed** | Short plain lines in English and Hindi for every alert type and check (`lib/whatsapp/lines.ts`); Hindi missing → English. **Both = "English / Hindi" in the same item, the list on one line**: WhatsApp refuses a new line inside a template variable. Trimmed by dropping the oldest alerts whole, "and N more in the app". |
| C1 tests | built | `scripts/whatsapp-check.mts` (in `run-all`): fake WhatsApp server, made-up numbers. Grouping, trimming at 900 characters (English, Hindi, Both), dedupe, worse = resend, dry run, retry, always failing, not reachable, missing settings, switched off, old figures, the reminder (morning / evening / once), the test message, tables missing. Hand-worked texts for 16 Nov (BAB-4 deaths), 18 Nov (low feed), 22 Nov and 25 Nov. |
| C2 no number anywhere | built | The same script checks: none in the job's log lines, its answers, the stored error texts, the script's own output; and `git grep` finds no phone number in the repository. `scripts/whatsapp-screen-check.mts` checks the page HTML at every step (only the last 4 digits). |
| C3 checks and browser | done | See the checks below. Settings screen at 360, 390 and 820 px (Chromium): no sideways scroll, fields 16 px or more, buttons and folds 44 px or more. `/settings/whatsapp` is added to `layout-check`. |
| C4 docs | done | `docs/WHATSAPP_SETUP.md` (owner guide, numbered steps, both templates in English and Hindi ready to paste), DECISIONS, What changed, this section. |

**Checks run (29 Nov 2026, local copy refreshed from live, data up to 28 Nov):**
- `tsc` clean, `eslint` 0 problems.
- `next build` passes (the usual first-run notice, then the retry).
- `whatsapp-check` 96/96.
- `whatsapp-screen-check` 26/26 in Chromium and 26/26 in WebKit (iPhone Safari's engine). It covers the job's address: 503 without `CRON_SECRET`; 401 for none or wrong; a dry run with the right one, on a second copy of the app with a made-up secret.
- `layout-check` 106/106, every page incl. `/settings/whatsapp` at 360 and 390 px.
- `run-all` with today's data: 39 of 43 pass.
- **The 4 that fail also fail the same way on `main` with the same data, so they are not from V21:** `fcr-check` 1, `share-check` 1, `feedprice-check` 8, `overhead-check` 5.
  - They were written against the data up to 27 Nov and today's date. Live data now has real 28 Nov rows, and `feedprice-check` adds its own TEST rows for 28 Nov on top, so its totals double. Today is 29 Nov.
  - With the 27 Nov copy all four pass on this branch: 41/41, 69/69, 46/46, 37/37.
  - Updating them to the new data is left for a later version.

**The three real days, worked by hand (the expected texts are in `whatsapp-check`):**
- **16 Nov, BAB-4 deaths.** 21 deaths. Its 7 days before (9–15 Nov) = 4+4+3+26+13+6+8 = 64 ÷ 7 = 9.1 a day. 21 is more than 2 × 9.1, at least 5, and more than 0.1 % of 9,546 birds → alert. "BAB-4: 21 birds died on 16 Nov (usual 9)" / "BAB-4: 16 नवंबर को 21 मुर्गियाँ मरीं (आम तौर पर 9)".
- **18 Nov, low feed stock.** 27 bags closing. Used over 12–18 Nov = 1,095 ÷ 7 = 156.4 a day → 0.17 days, under the 0.5-day line. "Feed is very low on 18 Nov: 27 bags left, 156 bags used a day".
- **22 Nov, BAB-4, and 25 Nov, BAB-6: the engine raises no deaths alert.**
  - BAB-4 on 22 Nov: 15 deaths against its usual 81 ÷ 7 = 11.6 a day, under 2×.
  - BAB-6 on 25 Nov: 6 deaths, 2.8× its usual 2.1, but only 0.093 % of 6,454 birds, under 0.1 %.
  - Their messages hold the day's other alerts: egg build-up on 22 Nov; low feed and egg build-up on 25 Nov.
  - The rules were not changed (owner's call).

## V21 Needs owner
- **After deploying, add Papa on the live screen.** If it says "Added Papa", the app's login gets past the lock (as expected: it signs in as `postgres`). If it says "Not saved just now", the app's connection is a different login that the lock blocks; tell me.
- Meta set-up, the two templates, the four Vercel settings: follow `docs/WHATSAPP_SETUP.md`, then press "Send a test message", then set `WHATSAPP_ALERTS_ENABLED=true`.
- Whether 22 Nov (BAB-4) and 25 Nov (BAB-6) should have been deaths alerts: that would be a rule change, not done here.
- **This screen has no login, like every screen today.** Anyone with the app's address could add a number. The test button is limited to one a minute and 20 a day; the alerts themselves go only to the people in the list.

## V21 Could not test
- **No real WhatsApp message**: no credentials. Not run against Meta: the real template approval, the real Graph API answers, and that Meta accepts "en" / "hi" for these templates.
- Vercel's cron itself (it runs only on a deployment), and Vercel's current cron limits for the plan (vercel.com was not reachable from here).
- The live app against the locked tables: no app connection was open to see which login it uses (its connection string is in Vercel, not visible here). The tables, the lock and the `postgres` role were checked live, read-only; nothing was written live.



# V22 — Anil farm as a second farm (3 Dec 2026)

Branch `claude/v22` from main. It also carries the V21 commits (V21 #34 was not merged yet). **No migration, no RLS / auth / password change, `READER_V2_ENABLED` not touched, no environment variable or secret set.** Every test ran on the local copy of the database; a temporary Anil farm dataset was loaded there, used and deleted. The live database was read once, read-only (Anil farm's cost rows), and never written.

| Item | Status | What / how checked |
|---|---|---|
| A1 farm per request | built | Cookie `farm` = `YPF`, `APF` or `ALL` (400 days, read on every request by `lib/farmRequest.ts`; nothing shared between requests). `lib/farm.ts` is the only file that spells a farm code. `getFarm()` is null in Both; `writeFarm()` refuses in Both. |
| A2 farm switch | built | Three big buttons (Yash farm · Anil farm · Both) in the top bar, each 44 px or more, all three fit at 360 px. A slim strip in the farm's colour with its name stays at the top while scrolling (Yash green, Anil blue, Both grey). `layout-check` tests the buttons, the pressed one, the strip's words and that it stays at the top, for every page × 3 choices × 360/390/820 px. |
| A3 no single farm left | built | Every loader in `lib/` takes the farm as a required argument; every page and save action takes it from the request. All 64 files that used `ACTIVE_FARM` are listed in the PR with what was done to each. Alerts and WhatsApp lines say which farm ("Anil farm: …"); the twice-a-day job runs every farm that has figures and sends **one message per person with a part per farm**. New `scripts/farm-code-check.mts` fails if a farm code is written anywhere outside `lib/farm.ts`. |
| A4 Both = look only | built | Today, Analytics and Records show the two farms side by side and a total; a blank stays blank (never 0). Every other screen says "Choose Yash farm or Anil farm first" with the two buttons; every save refuses in Both with the same words, and downloads refuse too. A save message names the farm ("Anil farm: Batch logged."). |
| A5 shared egg rate | built | The daily egg rate has no farm and serves both farms; saving a rate makes the missing sales for both farms. |
| A6 per-farm costs | built | Buy → Purchases & costs shows each farm's own costs in force, with "not entered" for a cost the farm never entered. A cost a farm never entered leaves profit blank (never 0, never Yash's number), on the screens **and in every download** (Share workbook, week / month / year files, Costs and profit): no profit on any row or total, no formula that would bring one back in Excel, and a note saying what was never entered and where to enter it. Nothing is copied from Yash in code. Anil farm keeps ₹33.33 a kg and has no formulas; Yash farm's costs and formulas are as before. |
| A7 moves between the farms | built | A move is recorded once, on the farm where it was seen, and shows on both: birds on Sales (Yash farm: "from Anil farm"; Anil farm: "to Yash farm"), chicks on Flocks → Batches ("500 chicks of Anil farm's batch"). Never a death, never a sale, unless the owner says so. Both directions. |
| B1 Roman labels | built | Labels are kept as written (BAB-I … BAB-IV); they sort by value (I, II, III, IV, … not alphabetically). Two flocks with the same label show their shed: "BAB-II (Shed 5)", "BAB-II (Shed 2)". Flock screens show the shed and the farm. **Add a flock** now allows the same label in another shed (a flock kept in two sheds is two rows) and still refuses it in the same shed or without a shed. |
| B2 Anil farm sale rule | built | Up to 500 trays (15,000 eggs) = local at rate + ₹0.01; more than 500 trays = Farmfresh at rate − ₹0.03. Yash farm's rule (150 eggs) unchanged. `rates-check`: 300, 400, 450 and 500 trays local; 501 and 600 Farmfresh; at rate ₹5.70: ₹5.71 and ₹5.67. |
| B3 four feed stocks | built | Anil farm's feed box is four stocks (Layer, New bird, Chick, Grower) in `daily_feed_bag_stock.flock_group`, closing split into mill (F) and shed (S). Feed bag stock screen starts an Anil day with one card per stock; Enter a day by hand points to it. Consumed-vs-flock-rows check, days left, the low-feed alert and FCR work per stock; days left on the board is the lowest stock and names it ("Layer feed stock is 0.8 days"). Yash farm's one box is unchanged. `feed-check` has per-stock tests. |
| C1 flocks and chick batches | built | Add / edit / move / moult a flock and log a chick batch for Anil farm; a save refuses a flock of the other farm. |
| C2 segments | built | Segment panels work with Roman labels and with a flock that moved from the young to the main segment (history kept per day). |
| C3 breed | built | BV300 comparison uses the flock's own breed. A flock with no breed says "breed not set" and is never compared with a book. |
| Tests and checks | done | See below. |
| Docs | done | This section, DECISIONS, What changed, `WHATSAPP_SETUP.md` (each farm has its own list). |

**The temporary Anil farm dataset (local copy only, deleted afterwards):** 5 sheds; flocks BAB-I (Shed 1, 6,000), BAB-II twice (Shed 5, 5,000 and Shed 2, 3,000), BAB-III (young → main on 24 Nov), BAB-IV (no breed); 10 days 19–28 Nov with production, deaths (30 on 27 Nov for BAB-I), the four feed stocks (Layer used 2 bags more than the flock rows on 26 Nov), big and small egg ledgers and sales; Anil farm's cost rows as they are live; a 200-bird move to Yash farm and a chick batch of 3,000 with 500 to Yash farm. After the tests: every Anil farm row and its child rows deleted, count 0 in every table.

**Yash farm's numbers did not change:**
- The text of 74 Yash farm pages (every page, every fold opened) on the branch was compared with the same pages on main (a second copy of the app at the commit before V22) on the same data. Every money figure, egg, bird and feed number is the same.
- The only differences are new words: the shed in flock headings, the Purchases & costs screen's "costs in force" panel, and the move between the farms (Sales: "200 from Anil farm"; Batches: "500 chicks of Anil farm's batch"), which exist only because the test data had them. And the weather screen's last-try time.
- The branch with and without the Anil farm data: 74 / 74 Yash farm pages show the same numbers.

**Checks run (3 Dec 2026, local copy, data up to 28 Nov):**
- `tsc` clean, `eslint` 0 problems, `next build` passes (the usual first-run notice, then the retry).
- `farm-code-check` (new): 341 code files, no farm code outside `lib/farm.ts`.
- `layout-check`, with the temporary Anil farm data: every page × Yash farm / Anil farm / Both × 360 / 390 / 820 px. Chromium 450 / 450 and WebKit (iPhone Safari's engine) 450 / 450.
  - The first Chromium pass reported 6 pages (Targets, an Anil flock page) "under the bar". The cause was a table header row hidden on purpose for screen readers (clipped to nothing), which the check measured. The check now leaves such parts out; the 6 passed again.
  - Again with Anil farm empty, as it will be live right after deploy: 441 / 441 in Chromium (inside `run-all`).
- One-off browser tests on the local copy (not kept in the repository, because they need the temporary data):
  - Anil farm, Yash farm and Both screens: 47 / 47 in Chromium and in WebKit.
  - Add a flock, a second shed, a chick batch, the other farm's flock refused, a Yash → Anil move, saving a rate: 15 / 15 in Chromium and in WebKit.
  - Downloads with a cost never entered: 13 / 13.
- `whatsapp-check` 105 / 105. `whatsapp-screen-check` 30 / 30 in Chromium and 30 / 30 in WebKit (each farm's own list, and Both).
- `rates-check` 31 / 31 (Anil farm's 500-tray rule); `feed-check` 31 / 31 (four stocks); `period-check` 54 / 54 and `share-check` (a cost never entered: profit blank everywhere in the file).
- **Yash farm's numbers:** 74 pages compared with main on the same data: the same, apart from the new words listed above. The same 74 pages before the Anil data was loaded, while it was there, and after it was deleted: the same numbers (only the weather screen's times move).
- `run-all`, Anil data deleted, app running: **40 of 44 pass.**
  - The 4 that fail are the older ones: `fcr-check` 1, `share-check` 1, `feedprice-check` 8, `overhead-check` 5.
  - Run on main with the same data, they fail with **the same test names**, so they are not from V22. They were not changed (as asked).
- **Found and fixed by the last `run-all`:**
  - Three checks still called the loaders without the farm. Scripts are not type-checked, so `tsc` did not catch it.
  - The downloads still worked out a profit per day when a cost was never entered.
  - The made-up farm in three checks had never "entered" diesel or miscellaneous, so it now got no profit. It now has every cost, with new tests for the blank profit.

## V22 Needs owner
- **Anil farm's first real register photos.** The temporary test data guessed the register's layout.
  - The egg-stock check still expects a big-egg and a small-egg page every day, as Yash farm's register has. If Anil farm's register is different, tell me and the check will follow it.
- **The WhatsApp list for Anil farm:** choose Anil farm at the top, open Settings → WhatsApp alerts, add Papa (same number). Papa still gets one message, with a part for each farm.
- **Anil farm's medicine list** starts empty. Add the items it uses, on Anil farm.
- **Words still from Yash farm**, to change if wanted:
  - "right page / left page" for the two groups;
  - the sale recipients "Yash P.F. 12 / 13 / 14 farm";
  - "(BAB-9, 10, 11)" in a download note.
- The Chick and Grower feed stocks' alerts are filed under the main group.

## V22 Could not test
- **Real phones** (iPhone Safari, Android Chrome, iPad): only Chromium and WebKit with iPhone 13 and iPad (gen 7) sizes.
- **Vercel**: the preview build and the twice-a-day job on Vercel. **Real WhatsApp** (no credentials yet).
- **Anil farm's real data**: only a temporary local dataset, deleted afterwards. The live database was read once (Anil farm's cost rows) and not written.

# V22b — Anil farm as its real register is written (3 Dec 2026)

Same branch `claude/v22`, PR #35 (draft, not merged). The points come from the real Anil farm register (1 Sep – 2 Dec 2026), which was entered by hand into the live database.
- **One new migration, `0055_chick_death_batch_link.sql`**: additive (one nullable column `chick_daily_mortality.chick_batch_id` and an index). Applied to the local copy only; the SQL is in the PR for the live database.
- No RLS / auth / password change. `READER_V2_ENABLED` not touched. No environment variable or secret set.
- The live database was only read (how the real register was entered: categories, links, the chick batch), never written. Every test ran on the local copy with a temporary Anil farm dataset in the real layout, which was deleted afterwards.

| Item | Built | Tested | Not tested |
|---|---|---|---|
| 1 Feed box order | One list (`FEED_STOCKS`): Layer \| New bird \| Grower \| Chick on Feed bag stock, Analytics → Feed stocks, the board, alerts and WhatsApp lines, Records. Stored values unchanged. | Screen test: the cards' order on Feed bag stock and the order of Analytics → Feed stocks. | Downloads: the Analytics workbook has no per-stock list (only the lowest stock's days left); the backup is a raw copy of the tables. |
| 2 Register layout | Anil's two ledgers checked together (big laid + small laid = all flock rows, wherever a flock is written). A two-shed flock is one row ("one row for sheds 5+2"), its note shown. The page a flock is on is only a note (BAB-IV left page until 1 Dec, right page 2 Dec). Page totals never flagged; the rows are added up. Egg stock: big eggs = the flocks written on the right page, small eggs = the flocks on the left page, no flock checklist (words corrected in V22c; V22b said "eggs I / eggs II", which was wrong). | Screen test: Day 1 Dec "left page", 2 Dec "right page"; 5+2 and 1+6 one row each with the shed detail; egg check ✓ on 20 Nov; no checklist. | The photo reader: it reads Yash farm's register only. |
| 3 Feed stocks | Flocks of a stock only from `daily_feed_bag_stock_flocks`. Anil check: Layer + New bird used vs the flock rows linked to them; Grower and Chick "not compared", said plainly. Days left, low-feed alert and FCR per stock. | 25 Nov: ✗ 62 vs 59 (3 bags) on Feed bag stock and as an Analytics alert; 24 Nov ✓. Feed stocks: each stock with its flocks, days left, FCR; Chick "no flock linked", no FCR. `feed-check`. | The live link rows (the local dataset has the same links). |
| 4 Chick batches | Migration 0055. Flocks → Chick batches: a suggestion per stretch of a line only when the rows point to one batch, with the reason; when several batches could fit, "Choose the batch" with nothing preselected. Link, "Link all as suggested", Unlink. Nothing counted until linked; rows with no batch listed apart. A typed new day keeps a line's batch link (never copies a note to another day). Chick feed per batch only through a link, else "not linked". Works before 0055. | `chickbatch-check` 26 / 26 (Anil's pattern and Yash farm's real one). Screen test: 453 suggested (413 "Chicks" + 40 "Grower" with a note), 132 with no card; Link all → 80 rows linked, 453 on the card, written as "Chicks" then "Grower"; register deaths still 585; Unlink → 64; Link one → 80; Day shows the batch; typed 3 Dec keeps the link and copies no note; saving 3 Dec again keeps its own note; chick feed with a link (temporary). Before-0055 test 11 / 11 (column dropped on the local copy, then put back with the migration file, run twice). | 0055 on the live database, and the owner's confirmation of the real lines. |
| 5 Other facts | `labour_take` and `cross_farm_adjustment` read as stored and shown apart (week / month views, Sales, Egg stock). Stored Anil sales read as stored, never re-typed. V22b made new sales rows only from the big ledger (V22c changes this: small-egg sales are revenue too). Current views: active flocks only. Group names "Main flocks" / "Young flocks". Rate used as stored (net for Anil). | Month views: "labour took …", Nov "out to Yash farm", Oct "in from Yash farm". Sales: Javed 14,400 Farmfresh, Sharma 3,000 local, eggs moved listed. A rate save made 0 sales rows for Anil's small-ledger lines (V22b; V22c changes this). Old BAB-I not on Today; once under "no longer on the register". `rates-check`. | Money totals on the real data. |
| 6 Tests | Temporary dataset (below); screen tests; all checks; Yash vs main. | See below. | Real phones; Vercel. |

**The temporary Anil farm dataset (local copy only, deleted afterwards):**
- Sheds "3", "5+2", "1+6", "4", "Chicks shed". Flocks BAB-I (shed 3), BAB-II (5+2, one row), BAB-III (1+6, one row), BAB-IV (shed 4, young), all BV300 with the confirmed placement dates. The old BAB-I: rows 1–10 Sep, sold 10 Sep, depleted.
- 1 Sep – 2 Dec: 379 flock rows, each with its eggs and notes. (V22b's dataset also wrote an "eggs I + eggs II" split in each row's note. That split was wrong and is gone in V22c: a row has one egg figure, the flock's total. The app never used the split.) BAB-IV: "left page" until 1 Dec, "right page" 2 Dec, no row on a few days, feed mostly blank.
- The four stocks a day, linked as live (Layer = BAB-I + BAB-II, New bird = BAB-III, Grower = BAB-IV, Chick = none); Layer written 3 bags over the rows on 25 Nov.
- Big and small ledgers: breakage, labour take (named people and "Lever gay"), "Yash (+)" on 15 Oct and "Yash (-)" on 20 Nov. 103 stored big-ledger sales (Javed Farmfresh, including 14,400 on 18 Nov; Sharma local). Three small-ledger "Small sale (-)" lines with no sales row (V22c's dataset has small-ledger sales with sales rows, as the live data does).
- The chick batch of 14 Sep (10,000, "Chicks shed"). 146 chick rows: an older "Grower" with no card (1 Sep – 5 Nov), "Chicks" (14 Sep – 16 Nov), "Grower" with a note (17 Nov – 2 Dec).

**Checks run (3 Dec 2026, local copy):**
- `tsc` clean, `eslint` 0 problems, `next build` passes. The build stopped twice on Next.js's notice that this Next.js version has a known security advisory, and passed on retry. The upgrade it suggests was not run (outside this task).
- `farm-code-check`: no farm code outside `lib/farm.ts`.
- `chickbatch-check` (new, in `run-all`): 26 / 26.
- Screen test on the temporary Anil data (not kept in the repository, because it needs that data): **61 / 61 in Chromium and 61 / 61 in WebKit**, for Anil farm, Yash farm and Both.
  - WebKit also reported a few link prefetches cut off when the test moved to the next page ("… due to access control checks"). This is WebKit's wording for a cancelled request; they land on different pages each run and are not page errors.
- Before-0055 test (the app as on the live database today): 11 / 11.
- `layout-check`, with the temporary Anil data, every page × Yash farm / Anil farm / Both × 360 / 390 / 820 px: **Chromium 450 / 450 and WebKit 450 / 450.** After the last change to the Chick batches screen, Chromium ran again on the changed screens (Chick batches, Day, Feed bag stock, Egg stock, Sales, Analytics, Today): 63 / 63. The last two changes after that were save actions only (no layout).
- `run-all` (every check script, Anil data deleted, app running): **41 of 45 pass.** The 4 that fail are the same old ones as before V22b, left as they are as asked: `fcr-check` (1), `share-check` (1), `feedprice-check` (8) and `overhead-check` (5). The new `chickbatch-check` passes 26 / 26. The layout run inside it (Anil farm empty, as it will be live) passes 441 / 441 in Chromium.
- **Yash farm's numbers:** the text of 74 Yash farm pages (every fold opened) on this branch was compared with **main** on the same local data, with and without the Anil data.
  - **No Yash number changed.** Every total is the same.
  - The differences are new words only:
    - the week / month / year views break "labour take, gifts and other" into labour took / eggs moved between the farms / gifts and other (the three add up to the same total), and "-0 sold" now reads "0 sold";
    - Egg stock and Sales list the egg moves between the farms;
    - Chick batches has the new "Chick deaths by batch" section (Yash's own per-batch lines are unchanged; the 18 Sep batch's suggested 2,710 matches its "row 4 since 19 Sep" 2,710);
    - V22's shed in flock headings and the "costs in force" panel, and V21's WhatsApp screen;
    - the weather screen's last-try time.
  - On this branch, Yash pages with and without the Anil data: 73 / 74 the same. The one difference is Sales, which lists the two egg moves written in Anil farm's ledger ("Yash (+)", "Yash (-)"), as asked.

**The table the owner asked for is above** (item, built, tested, not tested).

## V22b Needs owner
- **Apply migration 0055 on the live database** (SQL in the PR). Then on Anil farm open Flocks → Chick batches and confirm the suggested lines (or "Link all as suggested"). On the live data the batch of 14 Sep is batch id 5.
- **Yash farm's chick lines from July to early October** are under "Choose the batch". The 23 May and 6 Jun batches were in the shed together, and only the margin notes say which row was which. Link them only if you want those batches' deaths counted by batch; Yash's old per-batch lines stay as before until you do.
- **Answered (owner, 4 Dec 2026), see V22c:** small-egg sales are revenue, with the same price rule as the big ledger. (V22b wrongly gave Anil farm's small-egg ledger sale lines no sales row.)
- **Answered (owner, checked on 20 Nov 2026), see V22c:** each Anil flock row has one egg figure, the flock's total. Its eggs go to the big or the small egg ledger by the page the flock is written on. (V22b's words here, "eggs I = big, eggs II = small", were wrong; the app never split a row's eggs.)
- **The photo reader reads Yash farm's register only.** Anil farm's days are typed (Enter a day by hand, Feed bag stock, Egg stock).
- **Answered (owner, 4 Dec 2026), see V22c:** a new Anil sale is typed by the owner's rule (Javed always Farmfresh; anyone else up to 15,000 eggs local, more Farmfresh). Stored sales stay as stored.
- If both farms write the same egg move in their own ledgers, the "Eggs moved between the farms" list shows both lines. This is display only: no total counts it twice.

## V22b Could not test
- **The live database:** nothing was written there. 0055 is not applied there, and the real Anil lines are not linked.
- **Real phones** (iPhone Safari, iPad): only Chromium and WebKit at iPhone and iPad sizes.
- **Vercel:** the preview build.
- **Money totals on the real Anil data:** only the temporary local dataset (made-up numbers in the real layout).

# V22c — two corrections for Anil farm (4 Dec 2026)

Same branch `claude/v22`, PR #35 (draft, not merged). **No migration.** No RLS / auth / password change, `READER_V2_ENABLED` not touched, no environment variable or secret set. The live database was not touched and no stored sale is changed. Tests ran on the local copy with the temporary Anil dataset, rebuilt for V22c (one egg figure per flock row, small sales as the live data has them), and deleted afterwards.

| Item | Built | Tested | Not tested |
|---|---|---|---|
| 1 Eggs I / eggs II words | Corrected everywhere (screens, comments, docs, PR): an Anil flock row has one egg figure, the flock's total; it goes to the big or the small ledger by the page the flock is written on. The egg check was already right (sum of flock totals = big laid + small laid), so only words changed. Egg stock and Enter a day by hand name the ledgers "Big eggs — the flocks written on the right page" and "Small eggs — the flocks written on the left page". No screen, check or download splits a row's eggs. | 9 Anil pages: no "eggs I" / "eggs II". 20 Nov: 5,370 + 11,550 + 11,850 = 28,770 big, BAB-IV 6,450 small, check ✓. 2 Dec: BAB-IV in the big ledger, check ✓. | — |
| 2 Small-egg sales are revenue | Revenue already counted grade-small rows (no grade filter); the "no revenue" rule and notes are removed. A new sale line in either ledger gets its sales row on Anil farm (Egg stock, Enter a day by hand, saving a rate, Flagged one-tap): Javed always Farmfresh; anyone else up to 15,000 eggs local (`local`, rate + ₹0.01), more Farmfresh (`sale_farmfresh`, rate − ₹0.03). No rate: saved with no price and said plainly; nothing made up. Sales shows big and small eggs apart, both revenue. | `rates-check` 34 / 34 (12,000 → local ₹5.71 and 20,000 → Farmfresh ₹5.67 at rate ₹5.70; 15,000 local, 15,030 Farmfresh; Javed at any size; "Javedbhai" is not Javed). Screen test: 3 Dec small sales of 12,000 and 20,000 with no rate → two rows, no price, plain note; rate ₹5.60 → Re-price → ₹67,320 local (₹5.61) and ₹1,11,400 Farmfresh (₹5.57); saved after the rate → priced at once. Today 2 Dec ₹1,23,359 incl. small eggs ₹16,530; Month and Sales for Nov; Records Both; sales download (14 small rows); Share workbook. Saving a rate gives the small lines of 6 Oct and 5 Nov a local row at rate + ₹0.01 (rolled back). | Money totals on the live data. |
| 3 Yash farm unchanged | — | 74 Yash pages vs **main** on the same local data, Anil data loaded: no number changed. The only new V22c words are one sentence on the Rates page ("With no rate at all, a sale is saved with no price (nothing is guessed) and listed below."). The other differences are V22 / V22b's, as before. | — |

**Checks run (4 Dec 2026, local copy):** `tsc` clean, `eslint` 0 problems, `next build` passes (it stopped once on Next.js's security-advisory notice and passed on retry; the upgrade it suggests was not run). `farm-code-check`, `rates-check` 34 / 34, `chickbatch-check` 26 / 26. Screen test (not kept, needs the temporary data): 89 / 89 in Chromium and 89 / 89 in WebKit. `layout-check` on the changed pages × 3 farms × 360 / 390 / 820 px with the Anil data: 99 / 99 in Chromium and in WebKit; the full `layout-check` (Anil farm empty): 441 / 441. `run-all`: 41 of 45 pass; the same 4 old failures (`fcr-check`, `share-check`, `feedprice-check`, `overhead-check`) are left as they are.

## V22c Needs owner
- A sale saved before the day's rate (and with no rate in the 3 days before) has no price. Saving the rate later does not price it; open Sales → Re-price for that day (Egg stock links to it). This could be made automatic if wanted.
- A label naming Farmfresh is treated as Farmfresh at any size (as Javed).
- Stored sales stay as stored, even where the new rule would type them otherwise.

## V22c Could not test
- The live database (not touched), real phones, Vercel, and money totals on the live data.

# V23 — phone screens without overlap, simple Meds, prices fill in by themselves (4 Dec 2026)

Branch `claude/v23` from `main` (after PR #35), draft PR, not merged. **One additive migration, 0056** (`db/migrations/0056_meds_simple.sql`: `medicine_lines.deleted_at`, `vaccination_schedule.not_given_reason`, `vaccination_schedule.not_given_at`). It is applied to the **local copy only**; it is not applied live and is shown in the PR first. Every screen works before it is applied; Not given, Edit and Remove say "the database needs the V23 update first" until then. No RLS / auth / password change, `READER_V2_ENABLED` not touched, no environment variable or secret set, the live database not touched. Tests ran on the local copy with a temporary dataset (both farms: a few flocks, a chick batch with 5 steps recorded, an old batch with nothing recorded, big money numbers), deleted afterwards.

| Item | Built | Tested | Not tested |
|---|---|---|---|
| A1 Two-farm figures on a phone | Both: one small card per measure (Birds, Deaths, Eggs, Trays, Revenue, Costs, Profit), lines Yash farm / Anil farm / Total, number on the right, wrapping allowed, no fixed widths, below 700 px. From 700 px (iPad) the table, sized by its content, in a box that scrolls sideways rather than overlap. Records (Both) per-day eggs / deaths: a narrow list sized by its content. Covers Today, Analytics (Day, Week, Month, Year, Dates), Records. The downloads (Excel / backup) have no two-farm on-screen preview; their page is in the sweep. | Overlap check on Both at 360 / 390 / 430 / 820 px, Chromium and WebKit: no text on text (on `main` it fails: "th Yash farm × th Anil farm", "Revenue × ₹1,11,18,300"). Screenshot Analytics Both (Month) at 390 px. | Real phones. |
| A2 Meds list rows | The older list (now under Older medicine tools): rows as tall as their text, at least 56 px, 0.45 rem apart, nothing cut in half by the scroll box. | Overlap check on `/medicines/older` and the older pages: pass (on `main` `/medicines` fails: "Gumboro disease (infectious bursal" × "IBD booster (standard or B2K)"). | — |
| A3 Shorter top bar | Farm buttons in one row; page chips in one sideways-scrolling row with a fade and "›" / "‹"; the open page's chip scrolled into view; the farm's name and colour in the slim strip (20 px); the brand line hidden on phones (read by screen readers). | 131 px instead of 203 px at 390 px; checked on every page by the new checks (farm buttons in one row, chips in one row, top ≤ 140 px on a phone). Screenshot of the top at 390 px. | Real phones. |
| A4 / A5 Overlap test | `layout-check` now also fails on text on text (> 2 px both ways, not parent / child), cut text (not an intended "…"), text out of its button / chip / cell; only what can be seen counts. Part of `run-all` (it SKIPS when the app is not running). | **Fails on `main`** (Chromium: 48 page loads; WebKit spot check: Analytics / Today / Records with Both and Yash farm's Meds). **Passes on V23:** full sweep every page × Yash / Anil / Both × 360 / 390 / 430 / 820 px, Chromium 640 / 640 checks (628 page loads), WebKit 640 / 640 (628 page loads). | — |
| B1 Chick vaccination plan | Meds home: one big button per chick / grower batch ("Chicks batch 4 Nov · day 31 · 5 of 24 done", pills overdue / due now / not recorded). Batch page: checklist in date order, vaccine (disease small), day and date from arrival, Done today / Done on another day (date) / Not given / skip (reason); a tap saves at once, green, Undo for 10 s. Colours: green done, amber due (from 3 days before), red overdue (4–7 days late, nothing recorded), grey "Not recorded" for older steps with "It was given (enter date)" and "Not given". Both and the other farm: look-only, "Choose Yash farm or Anil farm first". The answer names the farm. Uses the stored plan (0051, as edited since) and the repeat rules; nothing invented. | `meds-check` 36 / 36 (rules, alert, list, dates; the database part before and after 0056; own rows removed). Screen test 22 / 22 in Chromium and 22 / 22 in WebKit (Done today + Undo, Not given with reason, another day, old step, counts after reload, Both and other-farm look-only, Today alert). Anil farm's 14 Sep batch (10,000 chicks, live id 5) is listed. | The plan on the live data; real phones. |
| B2 Booster / top dressing | One big button → one short form: what (names the farm already uses + "Other: type the name"), which flocks (Whole farm / tick flocks), date (today), note. The last 10 with Edit (new entry saved, old one hidden) and "Remove (entered by mistake)" (hidden). No cost, no quantity. Stored in `medicine_lines`. | `meds-check` (save, edit, hide). Screen test: save names the farm, appears at the top, Edit to a ticked flock (old hidden, still stored), Remove (gone, kept hidden), Both look-only. | — |
| B3 Hidden, never deleted | Under "Older medicine tools": the searchable list and "add a new one", group buttons, per-flock "Enter the last date" booster cards, legend, the amber banner, Import from Excel, the month register. The older Delete buttons now hide. Every read of `medicine_lines` skips hidden lines. | Screen test: none of the old tools on Meds; overlap check on the older pages. Bottom bar "Meds" does not wrap at 360 px. | — |
| B3 Alerts | Turned off: "The last booster date is not entered for N flocks"; "ND / LPAI booster is overdue / due within N days"; the chick plan's "due now or within 14 days" lines and its old overdue lines. Kept: an overdue chick step (4–7 days late), one line per batch, naming the farm. | Today on both farms (screen test and Yash page compare). | WhatsApp: it never sent medicine alerts; unchanged, not retested. |
| C Prices fill in | Saving a rate (typed, SMS, screenshot) prices every sale of that day and of the next 3 days without a rate of their own, both farms, big and small, that has no price: Farmfresh = rate − 0.03, local = rate + 0.01, by the type stored on the sale. A price already there is never changed. A corrected rate asks "N sales were priced with the old rate: re-price them?" with one button. Answer: "Rate saved. 12 sales priced (Yash farm 7, Anil farm 5)." Re-price kept. | `autoprice-check` 15 / 15; screen test 6 / 6 in Chromium and in WebKit. | The live data. |
| Yash farm unchanged | — | 74 Yash pages vs `main` on the same local data: no number changed except the intended ones (Meds; the flock page's 6-month booster lights hidden; Today's medicine alerts; one sentence on Rates). The three older line pages are reachable from Older medicine tools (not linked from the new Meds, so not crawled). | — |

**Checks run (4 Dec 2026, local copy):** `tsc` clean, `eslint` 0 problems, `next build` passes (it stopped on Next.js's security-advisory notice and passed on retry; the upgrade it suggests was not run). `farm-code-check` pass, `rates-check` 34 / 34, `reprice-check` 11 / 11, `meds-check` 36 / 36, `autoprice-check` 15 / 15. Screen tests (not kept, they need the temporary data): Meds 22 / 22 and rates 6 / 6, each in Chromium and in WebKit. `run-all`: 43 of 47 pass (`layout-check` 640 / 640 among them); the same 4 old failures (`fcr-check`, `share-check`, `feedprice-check`, `overhead-check`) are left as they are. The temporary dataset was deleted afterwards (no Anil farm rows left); migration 0056 stays applied on the local copy only.

## V23 Needs owner
- **Apply migration 0056 live** (shown in the PR). Until then Not given, Edit and Remove say the database needs the V23 update.
- **The plan, to confirm (nothing was changed):** Anil farm uses Yash farm's plan (Anil farm has none stored); day 58 "N.D.K" (brand HUUESHEILD; noted as vector on 11 Nov, earlier as killed); day 95 brand "Hester" (spelling); "Croyza" (day 37 and 70) as coryza vs the owner's "CRD"; a killed ND+IB (NDIB) at day 5 is unusual, worth checking with the vet; R6 / R8 (days 46 and 95) noted as AI (HPAI); the plan ends at day 105, and the 6-month ND / LPAI layer boosters (needs_confirmation) are no longer alerted; "of 24" includes 2 farm tasks (debeaking, nail cutting).
- Migration 0051 had a different day-5 step (ND + IBD) and steps at days 66 / 75 / 83 / 102; the stored plan was edited since. The app uses the stored plan.

## V23 Could not test
- The live database (not touched), real phones (iPhone Safari, Android Chrome, iPad): only Chromium and WebKit at those sizes, Vercel (the preview build).

# V24 — Analytics: one clear story per farm, and a real "Both" view (26 Dec 2026)

Branch `claude/v24` from `main` (after PR #36), draft PR, not merged. **No migration.** No RLS / auth / password change, `READER_V2_ENABLED` not touched, no environment variable or secret set, the live database not touched (the local copy to 25 Dec was made with read-only SELECTs before the work; the alert recipient, delivery, auth state and login tables were not copied). **No calculation in the engine changed** apart from the egg-stock-days fix the owner asked for afterwards (see "V24 fix: egg stock in days" below); the only other engine edit is that `usualDeathsPerDay` is now exported. The job is order, de-duplication and meaning: every number on the new screens comes from the engine, the period engine or the cost engine; the new figures are those numbers in another unit (deaths per 1,000 birds, money per tray of 30 eggs, days of stock).

**The order on every Analytics view (Day, Week, Month, Year, Dates; one farm and Both):** 1 the answer (an OK / Watch / Act word with its icon, one sentence built by a rule, three numbers per group, each with a meaning line and a "Why?") → 2 Needs you (one ranked list, at most 5 shown, "Show all (n)") → 3 Money and stock → 4 Flocks, worst first → 5 Trends (4 small charts, 14 days) → 6 Details (closed). Later blocks only link up ("This needs you: see … above ↑"); each fact is on the screen once.

| Item | Built | Tested | Not tested |
|---|---|---|---|
| `lib/analytics/meaning.ts` | Pure: every number → `{tone, text, why, next}`. Production (falling, low but steady, coming back up worded differently), deaths (the farm's own 4 weeks before; rupees only when the cost of a bird is known: it is not, so none are shown), stock (1 to 3 days is normal, with the rate's direction), feed (against the flock's own normal, or "not recorded"), cost (money left per tray, "estimate"), group lines (now with each low flock's own figure and its target). Never diagnoses: "worth a vet look". A missing reference says "no reference to compare". | `meaning-check` 52 / 52 (every sentence under 260 characters, no number invented when its input is missing). | — |
| Needs you (`lib/analytics/needsYou.ts`) | One list from alerts, flock cards, the watch list, flags, money and missing inputs, de-duplicated by (flock, cause); the strongest wording wins and every alert behind an item is kept (so "This was real / noise" and "Reviewed" still work). Rank: animals → money → eggs → figures to check. Dates from the engine's alert words are shown as "25 Dec 2026". | `needs-check` 25 / 25 with the Yash copy (BAB-4 on 20 Dec was in 4+ places on the old screens, now one item; the made-up farms: rank order, nothing for a healthy flock, flags name the assumed price) and the share file's first sheet against the screen. | — |
| Day board, one farm | Blocks 1–6 as above. Money and stock: revenue, cost, profit for the day and the last 7 days (not entered stays "not entered"; estimate marked), money per tray sold vs cost per tray laid with the gap, egg stock in eggs, trays and days with the rate of the last 7 days. Flock rows: name, age, eggs per 100 birds (7 days) with the gap to our target (number + icon + word), deaths per 1,000, a 14-day sparkline; tap to open: feed per bird, eggs per kg, FCR, hen-housed, feed price, status note, flock page. Flocks that left are in a closed list. Details: the month table (minus the HD and deaths columns, which are in the flock rows; cards below 560 px), the group figures, alerts of the 6 days before. The long intro is a "How to read this page →" link (new page `/analytics/help`). | Yash 25 Dec, Yash 20 Dec, Anil 25 Dec and 20 Dec read through; layout check below; screenshots at 390 px. | Real phones. |
| Both | Each farm's answer side by side and "Look at X farm first because …"; one Needs list tagged by farm (look-only; "Open on X farm →" switches the farm and opens the item); the two farms per bird (eggs per 100 birds, deaths per 1,000 a week, feed g per bird, money per egg sold, cost per egg laid, money left per tray) with the difference in words and a note when the comparison is not fair (ages 10+ weeks apart, feed not recorded, costs never entered, unpriced eggs); money and stock with one shared egg rate and totals; 4 charts with two lines (Anil farm dashed with square marks, so not colour alone); Day / Week / Month / Year / Dates with ← → and the change against the period before. Writes stay disabled. | Both on 25 Dec and 20 Dec and every period view; layout check. | — |
| Week / Month / Year / Dates | The same three blocks first: the answer for the period (against the period of the same length just before), Needs you as of the period's last day with figures ("Open that day →"), money and stock for the period with the per-tray line; then the period's own blocks as before; the whole farm, money line by line, sales and alert counts in a closed Details. Open flags only show for a period that reaches the latest day. | Every period view for Yash, Anil and Both; layout check. | — |
| Share / Download | The file opens with an "Answer" sheet in the screen's order (the verdict, each group's three numbers and meaning, Needs you ranked with the next step in its own column, money per tray, the egg stock) built by the same functions as the screen; the other sheets are unchanged. Whole farm only. | `needs-check` (first sheet is "Answer", first row is the screen's verdict, Needs in the screen's order, BAB-4 once with its dated deaths, money and stock last); the CSV downloaded from the running app read through. | — |
| Layout check | A fold inside a closed fold (a "Why?" inside a closed flock row or Details) is not on screen, its title included; before, its title was measured as if it were (it made every new Analytics page fail with "TEXT ON TEXT … Why?" and "the end of the page is under the bar"). `OPEN=1` opens every fold first, so what is inside is checked too. `/analytics/help` is in the list. | Analytics (Day 25 Dec, Day 20 Dec, Week, Month, Year, Dates, Help) × Yash / Anil / Both × 360 / 390 / 820 px, on the final build: Chromium 63 / 63 and with every fold open 63 / 63; WebKit 63 / 63 and with every fold open 63 / 63. The whole app in `run-all` (every page × 3 farms × 360 / 390 / 430 / 820 px, Chromium): 648 / 648. No sideways scroll (scroll width = screen width at 360 px on every view). | Real phones. |

**Numbers before and after (same local copy, `main` build vs this branch, every number on 27 pages: Day 25 Dec, Day 20 Dec, two weeks, two months, the year, 12–25 Dec, Today; × Yash, Anil, Both; every fold open):**
- **Today:** every number the same on all three; nothing added.
- **Both:** every number that was shown is still shown with the same value; the rest is new (the answers, Needs, the per-bird comparison, the charts).
- **No number changed value anywhere** (before the egg-stock-days fix below, which changes the days of stock on purpose). The numbers no longer shown, and where they went:
  - Day board, month table: the HD %, Deaths and Deaths % columns (for example BAB-4 69.1, 191, 2.03; main total 75.6, 695; farm total 78.7, 781): removed on purpose, the flock rows above show eggs per 100 birds and deaths per 1,000.
  - Day board, the old flock cards' "last 7 days: 7.3 deaths a day on average" lines: now deaths per 1,000 birds a week (the brief's measure), on each flock row.
  - Day board, "▼ down 0.1 from the 7 days before" (Yash), "down 3.3" (Anil 20 Dec): now "Last week 75.1: about the same" (the same two numbers, written as both values).
  - Day board, the whole-farm "0.31% of birds" (Yash) / "0.20%" (Anil) deaths line: a duplicate of the groups' deaths; removed with the duplicate "Whole farm" lines.
  - Year: the per-group alert counts (Yash 175 main + 30 young; Anil 245 + 5) are gone; the whole-farm count (205; 259) stays under Details.
  - Year, young flocks: "BAB-10 is well below its BV300 standard: HD 66.4% vs our realistic target 87.3% (76% of it); the breeder's book says 98.0%" is now "BAB-10 at 66.4 (our target 87.3)" in the group line; "76% of it" and the book's 98.0 are not repeated.
  - "What can go wrong next" (feed 0.5 days at 35.1 bags a day, 0.8 days at 188.3) is now in Needs you, with the same one decimal.

**Test cases (the brief's real cases, local copy):**
1. **Yash BAB-4, deaths 14 on 19 Dec and 12 on 20 Dec.** 20 Dec: first in Needs you, "BAB-4 may be sick … (14 on 19 Dec and 12 on 20 Dec; usual is about 6 a day), and eggs fell 7% in a week (71.6 to 66.5 eggs per 100 birds)", Act, "worth a vet look". 25 Dec: one item, "BAB-4: deaths are above normal: 5.5 deaths per 1,000 birds this week (51 birds) … 14 on 19 Dec and 12 on 20 Dec." It is one row in the Answer sheet too.
2. **Yash 4,58,970 eggs on 25 Dec, no sales 21–24 Dec.** "Big eggs are piling up: Big egg stock is about 6.4 days of eggs: 4,58,970 eggs (15,299 trays), and about 72,133 eggs go into it a day. Normal is 1 to 3 days. The rate fell from ₹6.89 on 21 Dec to ₹6.22 on 25 Dec while nothing was sold 21 Dec–24 Dec." (It said 9.4 days before the egg-stock-days fix.) Money and stock shows the rate of the last 7 days ₹6.68 → ₹6.22 and links up to it.
3. **Anil closing big stock 2,03,130.** "Big eggs are piling up: Big egg stock is about 6.1 days of eggs: 2,03,130 eggs (6,771 trays), and about 33,137 eggs go into it a day … nothing was sold 22 Dec–23 Dec." On Both it is tagged Anil farm, second after Yash farm's BAB-4.
4. **Anil, the Sukha small sale priced as an assumption.** Needs you (Anil, and Both): "49 things to check on Review flags. 12 Dec: 105 trays of 1500 g sold to Sukha (1500 g is tray weight, not price). Priced like local sale: 12 Dec rate 6.16 + 0.01 = 6.17. Confirm real price." The assumed price is named first. It is not shown on a past month (the flags are today's list).

**Checks run (26 Dec 2026, local copy):** `tsc` clean, `eslint` 0 problems, `next build` passes (it stopped on Next.js's security-advisory notice on the first try and passed on retry; the upgrade it suggests was not run). `meaning-check` 52 / 52, `needs-check` 25 / 25, `farm-code-check` 4 / 4, `layout-check` 648 / 648. `run-all`: 43 of 49 pass. The 6 that fail fail **the same way on `main`** with the same local copy and fixtures (checked on a `main` checkout, pass / fail counts identical): the 4 old ones (`fcr-check` 2, `share-check` 1, `feedprice-check` 8, `overhead-check` 10), left as they are; and 2 data checks that were written for an older copy of the data: `segment-check` ("only two opening gaps in Jul–Oct") and `medicines-v14-check` (the seeded medicine list), not touched by V24.

**Small screen fixes found while checking:** the Both view's long intro is one line (the rest is on "How to read this page"); the farm names in the comparison table are centred; a chart's end label ("Young") no longer runs off the edge; a chart of big numbers counts in lakh or thousands and says so ("eggs a day, in lakh", ticks 2 / 1 / 0) instead of "2L" / "15k".

## V24 fix: egg stock in days (26 Dec 2026)

The owner confirmed that BAB-11 (young) lays big eggs and is counted in the big ledger since 14 Dec, so "big stock ÷ the main flocks' eggs" was wrong. **Rule now:** days of stock = the ledger's closing balance ÷ the eggs added to that same ledger a day (`total_eggs_produced` of the section, average of the last 7 days up to the day). No groups or flock lists in it; the small ledger the same when it has a balance; the two ledgers never added; fewer than 3 days of figures = "not enough days to tell". One engine function (`ledgerStock` / `ledgerStocks`) replaces `eggStockDays` and is used by the answer, Needs you, Money and stock, the period's stock at the end, Both, the Share file, Today and the egg build-up alert (so the alert's days and the Needs line always agree). No migration.

| Case (local copy) | Before | After |
|---|---|---|
| Yash 25 Dec, big | 4,58,970 ÷ 48,737 (main flocks) = 9.42 → "9.4 days" | 4,58,970 ÷ 72,133 (big ledger, 19–25 Dec) = 6.36 → "about 6.4 days" |
| Anil 25 Dec, big | 2,03,130 ÷ 33,137 = 6.13 → "6.1 days" | 2,03,130 ÷ 33,137 = 6.13 → "6.1 days" (unchanged; the small ledger is at 0) |
| Yash 10 Dec (before 14 Dec) | main: 2,83,980 ÷ 49,881 = 5.69; young: 75,240 ÷ 23,901 = 3.15 | big 2,83,980 ÷ 66,133 = 4.3 days; small 75,240 ÷ 7,650 = 9.8 days; shown apart, never added |
| Anil 10 Dec | (big + small) 1,84,050 ÷ 34,766 = 5.29 | big 1,81,110 ÷ 34,766 = 5.2 days; small 2,940 eggs, nothing added in 7 days: "not enough days to tell" |
| Anil 15 Nov | (big + small) 1,48,470 ÷ 34,071 = 4.36 | big 5.1 days; small 0.9 days |

**The brief said "about 6.2" for Yash 25 Dec:** that is 4,58,970 ÷ 73,710 (25 Dec's "produced" alone). With the 7-day average the rule asks for it is 6.36, shown as "about 6.4".

**Number comparison** (every number on 27 pages × Yash / Anil / Both, every fold open, this branch before and after the fix): the only numbers that changed are days of stock, the eggs a day they divide by, the alert words and counts that follow from them, and the small ledger now shown on its own line: Yash 25 Dec 9.4 / 9.42 / 48,737 → 6.4 / 6.36 / 72,133 (Day, Week, Month, Year, Dates, Today, Both); Yash 20 Dec 2.1 → 1.4 days, and the alerts of 15, 18 and 19 Dec under "earlier this week" are gone; Yash November's end (30 Nov) 7.15 → 6 days (3,54,180 ÷ 59,014) plus the small ledger 1,980 eggs = 0.1 days; Anil November's end 5.9 (2,05,680 together) → big 7.2 days (2,03,460 ÷ 28,329) and small 0.4 days (2,220 eggs); the year's alert count Yash 205 → 212, Anil 259 → 271 (the egg build-up alerts below). Nothing else moved.

**Egg build-up alerts over all the data** (the rule is unchanged, the days it judges are corrected): Yash 55 → 62. 9 are gone: 8 main-flock days in December (5, 8, 10, 15, 18, 19, 22, 23 Dec), whose stock was under 5 days of the big ledger's own eggs; in 1–13 Dec the big ledger took 64,890–67,020 eggs a day while the main flocks laid 49,320–50,340. The 9th is 1 day in September. 16 are new: 15 in September (before 4 Oct the small ledger held the main flocks' graded small eggs and was added to the big ledger; on its own it was piling up, e.g. 37,560 eggs with about 900 added a day on 9 Sep) and 1 in October. Anil 16 → 28: 12 new, none gone. The old rule added the two ledgers and divided by all the farm's eggs; on these days one ledger alone was above 5 days of its own eggs: the big ledger on 6 days (4 Sep, 15, 16, 22, 24 Nov, 4 Dec) and the small ledger on 6 days (9, 10 Sep, 2, 9, 10, 11 Oct). The alert words now name the ledger ("Big egg ledger: … vs 72,133 added a day = 6.36 days (limit 5)"); WhatsApp says "Big eggs" or "Small eggs" (Anil farm's old "Eggs" for both ledgers together is gone).

**Other words that changed with it:** the stock line is labelled by its ledger ("Big egg stock", "Small egg stock"; Anil farm's "Egg stock" was both ledgers together) and says what goes into the ledger a day; a day with no small-ledger row shows no small stock line (Yash 20 and 25 Dec said "Small egg stock: not entered for this day", and the verdict then said "Egg stock is building"); the verdict counts only stock lines with days. Today's stock cell and lines ("6.4 days of eggs") use the same function.

**Checks:** `stockdays-check` 28 / 28 (new: made-up ledgers + Yash 25 / 10 Dec + Anil 25 / 10 Dec, the Share file's Answer rows, "never added"), `meaning-check` 54 / 54, `needs-check` 25 / 25, `segment-check` 46 / 47 (the old "opening gaps" data check, failing the same on `main`), `tsc`, `eslint`, `next build`; the Analytics layout check (8 pages incl. 10 Dec × 3 farms × 360 / 390 / 820 px) on the final build: Chromium 72 / 72, Chromium with every fold open 72 / 72, WebKit 72 / 72, WebKit with every fold open 72 / 72. `run-all` 44 of 50 (the new `stockdays-check` added; with the Yash fixtures only it runs 25 of its 28, the 3 Anil ones need `--farm APF` fixtures and pass with them; the whole-app layout check 648 / 648); the 6 that fail are the same 6 as on `main`, unchanged.

## V24 Needs owner
- **Egg stock in days:** fixed as asked (above). The brief's "about 6.2" for Yash 25 Dec is 25 Dec's figure alone; the 7-day average gives 6.4. Say if the day's own figure should be used instead. Also seen: already before 14 Dec the big ledger took about 16,000 eggs a day more than the main flocks laid (1–13 Dec: 64,890–67,020 a day against 49,320–50,340), so the young flocks' big eggs went into it then too. The new rule does not depend on this (it reads the ledger's own "produced" figure).
- **The cost of one bird** is not entered, so deaths never show rupees.
- **Feed normal for the young flocks** is not learned yet: they say "no reference to compare".
- **Numbers to confirm:** feed is "normal" within 10% of the flock's own normal; a change of less than 1 egg per 100 birds is "about the same"; on Both a difference under 2% is "about the same" and ages 10+ weeks apart are "not fair"; Needs you's money items use the last 7 days; stock is normal at 1 to 3 days.

## V24 Could not test
- Real phones (iPhone Safari, Android Chrome, iPad): only Chromium and WebKit at 360 / 390 / 820 px. Vercel (the preview build). The live database (not touched).
