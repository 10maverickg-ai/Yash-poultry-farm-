# Phase 1 Decisions

**Status: reviewed and approved by the owner (2026-07-03). These are final, not
provisional.** The "Noted for later phases" items at the bottom remain open.

Every choice below was either left open by the spec documents or is a gap/contradiction
between them that had to be resolved to write the schema. Items marked
**[owner's call per the brief]** were explicitly deferred to the owner in the docs;
the rest are the smallest resolutions I could make of ambiguities, flagged per instruction.

## 1. Flag/review fields on all extracted tables

**The contradiction:** the schema spec lists `flagged` / `flag_reason` / `reviewed_by_owner` /
`ocr_confidence` only on `daily_production`, but defines auto-flag validation rules for the
egg stock tables and `feed_stock` too — and the extraction spec says flagged records of
*every* register type get "written with `flagged = true`" and routed to the review queue.

**Resolution:** added the same four fields to `daily_egg_stock_summary`,
`daily_egg_stock_entries` (which additionally needs them for low-confidence category
classification flags), and `feed_stock`. No other tables got them: `sales` is derived, not
extracted; `feed_formulation` is owner-entered per the extraction spec; reference tables
aren't extraction targets.

## 2. Hybrid validation enforcement **[owner's call per the brief]**

The flag-for-review rules (HD% mismatch, mortality outlier, ledger balance, feed balance,
missing fields) **cannot** be hard DB constraints — a violating record must still be saved
with `flagged = true`, not rejected. So:

- **DB constraints:** primary/foreign keys, enums, uniqueness ("one row per flock per day"
  etc.), computed display columns, non-negative checks on counts/quantities.
- **SQL functions (`fn_validate_*` in migration 0006):** every flagging rule from the spec,
  returning an array of human-readable reasons. Phase 2 entry screens call these after each
  write and set `flagged` / `flag_reason` from the result. Nothing is ever rejected by them.

See `docs/VALIDATION.md` for the rule-by-rule mapping.

## 3. Plain SQL migrations, no ORM

Delivered as numbered SQL files + Docker Postgres 16 + seed files. Keeps Phase 2 free to
choose any web stack; an ORM can be layered on later without redoing Phase 1.

## 4. `stage_transition_dates` as jsonb

Spec offered "jsonb / separate table" without choosing. Went with jsonb, matching the
spec's own example shape: `{"chick_to_grower": "...", "grower_to_layer": "..."}`.

## 5. `feed_materials` has no `farm_code`

The spec says "every table below gets a farm_code field" but the `feed_materials` field
list doesn't include one. Treated it as a shared reference list (like `farms` itself) —
per-farm separation happens in `feed_stock`, which does carry `farm_code` ("each farm has
its own feed mill/stock"). If the two farms ever need different material lists, this
becomes a join table — flag if that's the case.

## 6. Uniqueness constraints implied by "one row per X"

- `daily_production`: unique `(flock_internal_id, date)`
- `daily_egg_stock_summary`: unique `(farm_code, date)`
- `feed_stock`: unique `(farm_code, material_name, date)`
- `daily_egg_stock_entries`: unique `(egg_stock_summary_id, sequence_order)`
- `feed_formulation`: unique `(farm_code, formulation_group, effective_date, material_name)`
  — this one is *inferred* (one quantity per material per group per version), not stated.

## 7. Extracted data columns are nullable

`mortality`, `eggs_total`, `feed_bags`, etc. allow NULL on purpose: a blank field in the
photo is a **flag condition** (record saved, flagged as "missing field"), never an insert
rejection. NOT NULL is reserved for identity/structural columns (date, farm, flock, keys).

## 8. Blank feed `purchase` column = zero, not missing

On the Feed Stock page a blank Purchase column almost certainly means "no purchase that
day," so `fn_validate_feed_stock` treats NULL purchase as 0 in the balance check and does
not raise a missing-field flag for it. Opening/Consumed/Closing blank *do* flag as missing.
**Confirm this reading of the register.**

## 9. Grading counts absent ≠ missing field

The four grade columns are the deliberate new addition and "may be absent on older pages,"
so `fn_validate_egg_stock_summary` does not flag them as missing fields. Once the habit is
established, this could be tightened — owner's call, later.

## 10. Any bird_population increase flags

The spec's rule says increases should only happen via "a logged transfer/placement," but no
transfer/placement event table exists in the spec. So Phase 1 flags **every** day-over-day
increase for owner review. If transfers turn out to be frequent enough to make this noisy,
that's a signal to add an event log (a schema addition — owner decision, not made here).

## 11. `daily_production.shed_code` stays raw text

Kept as-written (per "as written that day"), not an FK to `sheds` — supervisors' notation
may not match the shed master exactly, and mismatch shouldn't block a write. `sheds` itself
is included (spec: optional but recommended) with composite PK `(farm_code, shed_code)`,
and `flocks.current_shed` does FK to it.

## 12. Timestamps only where specified

`created_at` / `updated_at` exist only on `flocks` (the one table that lists them).
No audit columns were silently added elsewhere.

## Post-Phase-1 owner-approved addition: BV300 breed standards (2026-07-04)

Owner supplied `bv300-standards-reference.md` (compiled from Venky's BV300 2023
guide) and chose **option (b)** of the proposed surfacing approaches:

- **HD% and feed/bird/day vs standard → Phase 4 dashboard only.** Their gaps
  are persistent and daily values noisy; a daily flag would spam the queue.
- **Cumulative laying mortality vs the depletion curve → flag now** (rule 5 in
  `fn_validate_daily_production`, migration 0007): flags when a flock's excess
  over standard first crosses **+2 points**, re-flags only per further whole
  point — a quiet slow-bleed complement to the acute 3× spike rule.

Implementation choices to know about:

1. **Hen-housed base is approximated** as the start-of-day population
   (`bird_population + mortality`) of the flock's first Daily Production row at
   or after lay start (placement + 19 weeks) — the closest figure register
   data offers. The rule stays silent until such a row exists.
2. **Depletion standards are stored only at the guide's stated anchors**
   (wk 19 ≈ 0, 60 → 3.1%, 80 → 6.0%, 100 → 9.0%); comparisons interpolate
   linearly at query time and clamp past week 100. Interpolated values are
   never stored as if they were the standard.
3. **Table B granularity:** the reference is condensed to ~5-week steps.
   Fine for the mortality flag (the curve is near-linear), but the owner will
   pull the full week-by-week table before Phase 4 builds the HD% overlay,
   where early-lay steepness (25%→50% in one week) makes interpolation
   visibly wrong. Extra rows drop in with no logic change.
4. **Versioning:** every standards table is keyed by `guide_version`
   (currently '2023'); a future guide is new rows, never an overwrite.
5. **Table D (body-weight uniformity): not built** — a genuinely new metric,
   parked at the owner's direction. **Table E (water quality): seeded as
   reference only, no UI or flags.**

## Post-Phase-2 owner addition: daily_feed_bag_stock (2026-07-10)

Second Feed Stock register (migration 0008): made-up feed bag counts by
flock group, mirroring the register's two-group-side-by-side layout
("Layer (BAB 1-7)" / "Grower (BAB 8-10)"). Entry screen sits at
`/feed-bag-stock`, placed right after Feed Stock in navigation, matching the
owner's requested placement. Per the owner's explicit scoping, this round
built storage + validation + entry screen only — no records/flagged-queue
integration and no dashboard, both left for a later pass if wanted.

**Interpretation flagged for confirmation:** the cross-table validation rule
("consumed_bags should equal SUM(daily_production.feed_bags) for flocks
belonging to that group") needs a way to know group membership per date.
Nothing in the existing schema provides this — `flock_group` here, like
`feed_formulation.formulation_group`, is free text with no FK to flocks, and
BAB-number ranges shift under renumbering exactly like shed assignment does
(the reason `daily_production.shed_code` is captured per-row rather than
read live off `flocks.current_shed`). Rather than parse the group label or
trust a mutable "current group" attribute — either of which could silently
give the wrong answer for a past date after a later regrouping — membership
is captured explicitly at entry time via a new junction table,
`daily_feed_bag_stock_flocks`, populated by a flock checklist in the form.
This is an interpretation, not a literal instruction; flag if a different
mechanism (e.g. reusing `feed_formulation.formulation_group` as the join
key) was intended instead.

**Sample register photos** (owner-supplied, 2026-07-10) saved to
`docs/sample-registers/` as Phase 3 fixtures — real handwriting, the
two-group side-by-side layout, and label abbreviation quirks ("BAB", "13
BAB", "18 BAB") a written spec alone doesn't capture. A bottom
"Feathers/Claws"-style adjustment block visible on the Daily Production
photos doesn't map to any current field — noted in the sample-registers
README as a candidate for a future register addition, not built here.

## Post-Phase-2 owner addition: chick_batch_log (2026-07-10)

Lightweight holding table (migration 0009) for chick/grower batches that
don't have a BAB number yet — deliberately no FK to `flocks`. Once a batch
is numbered, the owner creates it properly via the normal "New flock" form;
nothing here converts automatically or is auto-removed. Entry screen at
`/chick-batches`, placed next to Flocks/Sheds in navigation. Only
validation is missing-`shed_code`/missing-`total_birds`, per instruction —
no cross-checks against anything.

## Phase 3 kickoff: photo upload + Daily Production extraction (2026-07-14)

First real slice of Phase 3, scoped deliberately narrow: photo upload +
storage, and Claude-vision extraction for **Daily Production only**. Egg
Stock Ledger and Feed Bag Stock extraction are next — both often appear on
the same photographed page as Daily Production (confirmed by the owner),
but their write-paths (ledger line categorization + running balance, and
flock-group linking) aren't wired into the extraction flow yet. The current
prompt explicitly tells the model to ignore those blocks rather than
half-extract them.

**Storage:** Supabase Storage (`register-photos` bucket, public read —
consistent with the app's current no-auth posture), not Vercel Blob, to
reuse infra already paid for. Bucket is created via plain SQL
(`supabase/storage_setup.sql`) pasted into the SQL Editor, same pattern as
every migration — Storage buckets are just rows in `storage.buckets` in the
same Postgres database, so no separate Storage API call was needed to set
this up (useful, since this sandbox can't reach Supabase's HTTP APIs any
more than it could reach the raw database port). Uploads happen
server-side using the project's secret key, which bypasses RLS — no
`INSERT` policy needed or defined; nothing else can write to the bucket.

**AI approach:** Claude vision via tool-use (structured JSON output), per
the build brief's own direction — not a traditional OCR engine, since the
task is interpretive. Structural validation (`fn_validate_daily_production`)
runs independent of the model's self-reported confidence, per the
extraction spec's "independent of OCR confidence" rule — a confidently
wrong extraction still gets caught by the same arithmetic checks manual
entry already relies on. Low self-reported confidence (<0.6) on any field
is itself folded into the flag reasons, alongside the structural checks.

**Unresolved flock labels:** `daily_production.flock_internal_id` is
`NOT NULL` (Phase 1, owner-approved) — a label that doesn't resolve via
`resolve_flock_internal_id` genuinely cannot be written as a row under the
current schema. Rather than change that constraint or invent a new holding
table under time pressure, unresolved labels are simply not written and are
surfaced directly on the upload result page (usually means an unlogged
renumbering event or a misread label) — other flocks on the same photo that
do resolve are still written normally.

**New environment variables** (all three needed in Vercel for this to work
live): `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (Storage), `ANTHROPIC_API_KEY`
(extraction). None of these are testable from this sandbox — same network
restriction as the original database setup — so end-to-end verification
happens once the owner adds them.

## Phase 3 increment 2: multi-section extraction fix + two-pass recheck (2026-08-08)

**Multi-section bug:** confirmed against real photos already in this
conversation (same date, two-page spread) that a Daily Production photo
routinely shows flock blocks split across TWO separate physical tables — a
main table on one page, a shorter continuation table on the facing page,
often sitting below unrelated handwritten arithmetic that made it easy for
the model to treat as "not part of the register." The original prompt
described "flock blocks stacked vertically" as if there were a single
stack, which is exactly the framing that would make a model stop after the
first, more prominent table. Fixed by rewriting the prompt to explicitly
describe the two-page/two-table pattern and instruct the model to scan the
entire photo, plus adding a self-reported `sections_found` count — not a
correctness guarantee by itself, but it forces the model to consider the
question and gives the app something concrete to log per upload.

**Two-pass extraction:** first pass runs exactly as before, no reference
photos attached, on every upload. Only flocks that end up flagged (low
self-reported confidence or a structural validation mismatch) trigger a
second pass — one batched call per upload (not per flagged flock) that
re-sends the original photo plus up to 4 reference photos, pulled directly
from rows the owner has already confirmed correct on `/flagged`
(`reviewed_by_owner = true`, `flagged = false`) — no separate curation step.
A recheck's value only overwrites the first-pass value if it comes back at
confidence ≥0.6 and at least as confident as the original read; otherwise
the row stays flagged with its original reasons, same as if no recheck had
run. Before enough rows have been reviewed to supply references, the second
pass simply has nothing to draw on and the row stays flagged for manual
review — same fallback as today, just reached from a different path.
Batching into one call per upload (rather than one per flagged flock)
matters for cost: the reference photos are the expensive part of this call,
and a handwriting-heavy page can flag several flocks at once.

**Correction (2026-09-18):** the live test on the real Aug 1 two-section
photo showed the prompt fix above did NOT resolve the bug — BAB-1 through
BAB-7 were still completely missing from the extraction (no row, no flag,
nothing), only BAB-8/9/10 came through. The root cause is still open; see
the next entry for the diagnostic groundwork needed to actually
distinguish "model still isn't seeing the second table" from "it saw both
but something downstream dropped one" before attempting another fix.

## Phase 3 increment 3: extraction diagnostics in the DB, not just logs (2026-09-18)

Every diagnostic from the extraction call (`sections_found`, `page_notes`)
was previously console.log'd only — visible in Vercel's function logs,
which the owner cannot reliably reach from the mobile interface. Added
`sections_found` and `page_notes` columns directly on `daily_production`
(migration `0010_extraction_diagnostics.sql`), populated by every photo
upload and surfaced on `/flagged` right under the flag reason. Follows the
same denormalized pattern already used for `source_photo_url`: these are
properties of the whole photo/extraction call, not of any one flock, so
every flock row from one upload carries identical values — redundant, but
visible per-row in Supabase's Table Editor with no join and no log access
needed. This is what actually lets us tell apart the two candidate causes
of the still-open multi-section bug: `sections_found = 1` means the model
never saw the second table at all; `sections_found = 2` with flocks still
missing means extraction found both but something downstream dropped one.

**`flocks.current_bird_count` mirror — flagged rows excluded (owner
request, 2026-09-18):** the mirror-update query (present in both the photo
upload path and manual production entry — same query, same bug in both
places) previously used the latest dated `bird_population` reading
regardless of `flagged` status. Fixed in both places: a flagged row is now
excluded both as the update's source AND from the "does a later reading
exist" check, so an unreviewed OCR misread — or an unreviewed manual-entry
typo — can no longer push a wrong number into the live flock register
before the owner reviews it on `/flagged`. Flagged-data write behavior
itself is unchanged (owner confirmed: write immediately, flag for review,
same as manual entry already works) — this only narrows what the
*downstream mirror* is allowed to trust.

**Multi-section fix confirmed working (2026-09-18):** the Aug 1 live test
proved the vision/prompt side is genuinely fixed — the model's own notes
show it correctly found both table sections with the right subtotals. But
every one of the 10 flocks then failed to write a row: `resolve_flock_internal_id`
did (and by design was always meant to do) an exact, case-sensitive,
whitespace-sensitive string match between the extracted label and
`flock_label_history.display_label`. A handwritten register will never be
that literal day to day — "BAB 1" vs "BAB-1" is normal variation, not an
error — and the old code treated any such mismatch as "this flock doesn't
exist," discarding the row's numbers entirely (only ever visible in the
ephemeral upload-result screen, gone the moment the owner navigated away).

## Phase 3 increment 4: forgiving label matching + never lose extracted data (2026-09-18)

**Fuzzy matching (`lib/extraction/flockMatch.ts`):** labels are now
compared after normalizing case, whitespace, hyphen-vs-space-vs-nothing,
and leading zeros — "BAB 1", "Bab-1", "bab1", and "BAB-01" all normalize to
the same form as the stored "BAB-1". Deliberately NOT edit-distance /
typo-tolerant matching on the identifying digits themselves: this farm's
labels (BAB-1 .. BAB-10) differ from each other by exactly one character,
so treating a one-character difference as "probably the same flock" would
risk silently filing one flock's numbers under a different real flock's
identity — confirmed safe by testing that all ten labels still normalize to
ten distinct forms, no collisions.

**Never silently drop unmatched data:** even after normalization, a label
that matches zero (or, in the case of a `flock_label_history` data problem,
more than one) active flocks used to mean the row was discarded outright —
`daily_production.flock_internal_id` is `NOT NULL` (Phase 1, owner-approved),
so there was nowhere else for it to go. New `unresolved_extractions` table
(migration `0011`) holds the raw numbers plus the exact as-written label
instead; `/flagged` gets a new "Unmatched flock labels" section showing
those numbers with a dropdown of active flocks, and picking one calls
`resolveExtraction` (`app/flagged/actions.ts`), which writes a normal
`daily_production` row via the same `insertDailyProductionRow` helper the
upload path itself uses — new shared module
(`lib/extraction/writeDailyProduction.ts`) so the insert/validate/flag logic
isn't duplicated a third time. `register_type` is a text discriminator, not
an enum, so Egg Stock Ledger and Feed Bag Stock extraction can reuse this
same holding table later without another migration.

**Open question, not yet resolved:** why did all 10 labels fail uniformly
rather than a handful — a fully systematic formatting difference (e.g. the
model consistently writing "BAB 1" with a space because that's how the
label and number are visually stacked on the page) and a `flock_label_history`
date-coverage gap for 2026-08-01 would both present as "100% failure," and
this sandbox has no way to query the live database to tell them apart.
Asked the owner to check `flock_label_history` coverage for that date
directly in Supabase's Table Editor as a parallel diagnostic. If the fuzzy
match now resolves all 10 cleanly, it was formatting; if any still land in
`unresolved_extractions`, that specific label's history coverage needs a
look next.

## Phase 3 increment 5: drop shed_code from extraction; HD% trace (2026-09-18)

**shed_code no longer extracted (owner decision):** it was adding noise,
not signal — a low-confidence read of it could flag an entire row via the
low-confidence-on-any-field rule even when the six fields that actually
matter (label + the five `RECHECKABLE_FIELDS`) were all read cleanly, and
unlike those five it was never part of any structural validation rule to
begin with. Removed from `ExtractedFlockRow`, the tool schema (including
its own `required` list and the per-field `confidence` object), and the
prompt text in `lib/extraction/dailyProduction.ts`. The
`daily_production.shed_code` **column stays** — manual entry
(`ProductionEntryForm.tsx`) still writes it — this is purely an extraction
scope change, not a schema change. Downstream call sites in
`app/upload/actions.ts` now pass `shedCode: null` explicitly; the
"Unmatched flock labels" table on `/flagged` dropped its Shed column since
it would always read empty for extraction-sourced rows now.

**HD% ~10x-off trace (owner report on BAB-9):** grepped every file in the
repo referencing `hd_percent`, `eggs_total`, or `bird_population`. There is
exactly one place HD% math happens — `fn_validate_daily_production` Rule 1,
`eggs_total / bird_population * 100` — the standard hen-day-percent
formula, and it's identical between the 0006 version (superseded) and the
0007 version that's actually live. `hd_percent` itself is never computed or
overwritten anywhere else; it's stored exactly as extracted or as typed
manually. Also checked both INSERT statements that populate
`daily_production` for a column-order/swap bug (a "wrong column read into
the formula," per the owner's own hypothesis) — none found; parameter
order matches column order in both `lib/extraction/writeDailyProduction.ts`
and `app/production/actions.ts`.

**Conclusion: no divisor bug found in this code.** The formula divides
exactly the two numbers it should. A clean ~10x discrepancy is far more
consistent with a genuine misread of one of the three numbers involved
(`eggs_total`, `bird_population`, or the written `hd_percent` itself) — a
decimal-point placement error is the classic way a handwritten or
photographed percentage ends up exactly ~10x off, and this system has no
way to detect that from the numbers alone (a plausible-looking wrong
number passes the same arithmetic check a correct one would, just at the
wrong scale). Rather than guess further without BAB-9's actual stored
values, migration `0012` makes every future HD% mismatch self-diagnosing:
the flag reason now states `eggs_total` and `bird_population` directly
(`"HD% mismatch: written X%, calculated Y% (E eggs / B birds x 100)"`),
visible on `/flagged` with no second lookup — satisfies "trace exactly
which two numbers it's dividing" as a standing feature, not a one-time
debugging answer.

## Phase 3 increment 6: label misread root cause found — the "BAB" prefix, not the number (2026-09-28)

**Root cause of the 10/10 match failure (owner diagnosis, confirmed by
inspecting `unresolved_extractions`):** not a formatting convention issue
and not a `flock_label_history` coverage gap — genuine OCR misreads of
untidy handwriting, e.g. "18AB-2", "18BB-6", "BAB-I". The numbers/eggs/
mortality/feed themselves were being read correctly throughout; only the
label was wrong. Every flock on this farm is "BAB" plus a number 1–10 —
nothing else — so the letters carry zero identifying information and were
exactly the part of the label the model was struggling to read cleanly.

**Prompt fix (`lib/extraction/dailyProduction.ts`):** added a dedicated
LABELS section telling the model the label convention directly (BAB +
1–10, nothing else), that the handwriting is untidy, to spend its reading
effort on the number rather than the letters, to always output
"BAB-<number>" with an ordinary digit, and to convert a Roman numeral if
it sees one (explicit I–X mapping, since "BAB-I" was one of the actual
failures). Also told it the expected ascending order (1–7 main table, 8–10
continuation table) as a self-check — phrased as "look again if a number
breaks the sequence," explicitly NOT as license to force a digit to fit
the sequence when it genuinely reads differently, matching this system's
standing rule of never guessing a plausible value over a real illegible
one. The "1 to 10" range is hardcoded to this farm's current flock count —
flagged in the code comment as needing a manual update after the next
renumbering event (per `flock_label_history`'s own migration note,
roughly an annual event), rather than built to auto-derive the live range
from the database, since that would add a moving part this specific fix
doesn't need yet.

**Matching fix (`lib/extraction/flockMatch.ts`):** added `matchByNumber` as
a further fallback after byte-exact and cosmetic-normalized matching both
fail — extracts the LAST contiguous digit run from both the raw label and
each active label (not the first: the observed failure mode is a spurious
*leading* digit run from a garbled "BAB" prefix, e.g. "18AB-2" — the real
flock number is the trailing "2"), and matches only when exactly one
active flock shares that number. Comparison stays exact-once-parsed on the
digit itself (never edit-distance/"close enough" between different
numbers) — same standing rule as `normalizeFlockLabel`, re-verified here:
tested all ten real labels (BAB-1..BAB-10) plus the actual six garbled
strings from `unresolved_extractions` against this logic. Four of the six
garbled labels ("18AB-2", "18AB-3", "18BB-6", "18AB-7") now resolve
correctly through matching alone; the two Roman-numeral cases ("18AB-I",
"BAB-I") have no digit at all for `matchByNumber` to find and stay
unresolved — matching can't recover a digit the model never output, so
these depend on the prompt fix converging on "BAB-1" going forward. The
two fixes are complementary, not redundant: prompt fix reduces how often
the number-only fallback is needed at all; matching fix is the safety net
for whatever garbled reads still get through.

## Phase 3 increment 7: soft delete for flagged records + HD% official/written split (2026-09-28)

**Soft delete (owner request — old test uploads were piling up in
`/flagged` with no way to clear them):** added `deleted_at timestamptz`
to `daily_production` and `unresolved_extractions` (migration
`0013_soft_delete.sql`). Never a hard `DELETE` — matches this system's
standing "write but flag/mark, never destroy" philosophy, now extended to
"clear but don't destroy." Every query touching either table was audited
and given a `deleted_at IS NULL` filter (or the LEFT JOIN-condition
equivalent, so a deleted row behaves as "not entered" rather than
excluding the whole flock/date slot) — not just `/flagged` itself but
every downstream analytics/cross-register query: `lib/production.ts`
(entry-screen JOIN), `lib/eggstock.ts` (production-sum cross-check for
the Egg Stock Ledger), `lib/feedBagStock.ts` (feed-bag entry-screen
JOIN), the `flocks.current_bird_count` mirror updates in both write
paths, and both `fn_validate_daily_production` and
`fn_bv300_cum_mortality`'s own internal lookups. The old table-level
`UNIQUE (flock_internal_id, date)` became a partial unique index
(`WHERE deleted_at IS NULL`) so a soft-deleted row no longer blocks
re-inserting a fresh row for the same flock+day — verified locally: a
deleted row stays in place untouched, a fresh insert for the same
flock+date succeeds, and a second insert against the new active row
correctly hits `ON CONFLICT ... WHERE deleted_at IS NULL` instead of
erroring. "Mark reviewed" is unchanged and stays semantically distinct
from Delete: reviewed acknowledges a genuine event (e.g. a real
mortality spike); delete is for wrong or duplicate data (e.g. a
re-uploaded test photo). `/flagged` gained a per-card Delete button (with
a `confirm()` naming the flock and date) on both flagged Daily Production
cards and Unmatched flock label cards, a GET date-range filter, and
checkbox multi-select with a sticky bulk-delete bar — implemented as a
client component (`FlaggedProductionSection.tsx`) that calls the new
`deleteFlaggedRecords` server action directly (not via `<form action>`)
and follows up with `router.refresh()`, since Next.js Server Actions can
be called like plain async functions from a Client Component event
handler. egg_stock/feed_stock cards are unaffected — the owner's request
named Daily Production and Unmatched labels specifically, and those two
registers have no extraction pipeline or `deleted_at` column yet.

**HD% official/written split (owner request — rounding differences
between the supervisor's written HD% and the app's calculated HD% were
flooding `/flagged`):** `hd_percent` is now a Postgres `GENERATED ALWAYS
... STORED` column (`eggs_total / bird_population * 100`, rounded to 2
decimals) — permanently correct, un-writable, and used everywhere as the
"official" analytics value with zero code changes needed on the read
side (`/records` reads plain `hd_percent` and got the new official value
for free). The supervisor's originally written/typed value moved to a
new `hd_percent_written` column, kept purely for reference/audit — every
INSERT and `ON CONFLICT ... DO UPDATE` that used to target `hd_percent`
now targets `hd_percent_written` instead (Postgres rejects any explicit
write to a generated column). The mismatch-flag rule in
`fn_validate_daily_production` (migration `0014_hd_percent_split.sql` —
required a `DROP FUNCTION` + fresh `CREATE FUNCTION` since changing a
function's OUT-parameter shape isn't allowed via `CREATE OR REPLACE`)
now flags only when `abs(hd_percent - hd_percent_written) > 1.0` point;
a gap of 0.2–1.0 points is written to a new `hd_percent_note` column
instead — a quiet, non-flagging note shown on the entry screen under the
HD% field — and a gap under 0.2 is treated as exact. Verified locally:
an 85%-written vs. 90%-calculated row (5-point gap) flags with the exact
expected reason string; a 90.5%-written vs. 90%-calculated row (0.5-point
gap) does not flag and gets the expected quiet-note text. One
self-caught bug during implementation: the two-pass recheck/reapply path
was initializing `hd_percent_note` to `null` on every reapply regardless
of whether that recheck touched HD-related fields, which would silently
wipe a legitimate note computed on the first pass — fixed by threading
the first pass's note through `PendingRecheck` and defaulting the
reapply loop to preserve it.

Both migrations (`0013_soft_delete.sql`, `0014_hd_percent_split.sql`)
were run end-to-end against a local Postgres 16 instance via
`scripts/apply.sh` before shipping, given the unusual SQL involved
(generated columns, a function signature change, partial unique indexes
paired with matching `ON CONFLICT ... WHERE` clauses) — all 14
migrations and 3 seeds applied cleanly, and the functional tests above
were run against the resulting schema, not just reviewed by inspection.

## Phase 3 increment 8: runaway-extraction defenses + digit-accuracy pass (2026-09-28)

**Root cause of the Aug 2 upload failure (owner report):** a photo of the
2026-08-02 register came back from extraction reporting 2774, then 2784,
"flocks" for a 10-flock page — the model got stuck in a repetition loop
instead of stopping once it had covered every flock. No schema change was
needed to fix this (owner's explicit constraint) — everything below is
prompt, application logic, and one new defensive layering, all in
`lib/extraction/`.

**Layered defenses, in the order they actually run:**
1. **Schema hint:** `flocks` gained `maxItems: 20` (double the farm's
   current 10-flock count, headroom for growth) — a strong hint to the
   model, not a guarantee, since Anthropic's tool-use JSON schema isn't
   grammar-enforced for array-length constraints the way `required`/types
   are.
2. **Token ceiling:** `max_tokens` is now a named, reasoned constant
   (5000 — comfortably fits a genuine ~20-flock extraction with the richer
   per-flock schema below, per the token-budget math in the code comment)
   instead of an unexamined round number. A response that hits this ceiling
   (`stop_reason === "max_tokens"`) is never trusted as a real result — it
   throws `ExtractionTruncated` immediately, since a cut-off tool call's
   JSON may be structurally patched up but isn't a genuine read of the page.
3. **Dedupe + sanity check (`extractDailyProductionSafely`):** after
   extraction, rows are deduped by normalized label (collapsing a harmless
   verbatim repeat of the same flock down to one entry). If the *distinct*
   count still exceeds active-flock-count + 2, that's treated as a real
   failure, not a data-quality issue. Verified directly (not just by
   inspection): a simulated 2774-row loop that just repeats the same 10
   labels collapses to 10 (passes, upload proceeds normally); a simulated
   loop of 500 *genuinely varying* labels stays at 500 distinct (correctly
   fails) — dedup only forgives harmless exact repetition, never masks
   actual hallucinated content.
4. **One retry, stricter prompt:** on a first-pass failure (truncation or
   the sanity check), a second attempt runs with an added instruction
   naming exactly what likely went wrong ("you were repeating rows —
   each flock appears exactly once, stop the moment you'd repeat a label").
5. **Clean rejection, never saved:** if the retry also fails, the upload
   returns a plain friendly error ("extraction returned an implausible
   number of rows... please retry") and **no transaction is ever opened** —
   this isn't "we chose not to call INSERT," there's structurally no DB
   write path reachable for a rejected extraction.

**Prefix normalization (owner report — "18AB-1", "13AB-1" both meaning
BAB-1):** `normalizeFlockLabel` (`lib/extraction/flockMatch.ts`) gained a
rule collapsing a leading 1-2 digit run immediately followed by "AB" to
"BAB" — this scribe's "B" is sometimes misread as a stray digit or two,
but the letters "AB" still come through, and a genuine "BAB-N" label never
starts with a digit so this can't misfire on an already-correct one. Unit
tested directly against all the reported garbled forms plus edge cases
(hyphenated, spaced, no separator, a hypothetical real "BAB-18"). This
also strengthens the dedupe step above, since it's the same normalization
function.

**Technical-detail line on save failure (owner report — "please retry"
with nothing else to go on):** a DB write failure now also returns the
real Postgres/driver error text (never the primary message — that stays
plain — as a secondary "Technical detail" line on the page) so the owner
has something concrete to relay when reporting a stuck upload.

**Digit-accuracy pass, same upload flow:**
- **Repeated-copy cross-check:** the register actually writes each flock's
  egg figure up to three times (the "I", "II", "Total" columns) and, when a
  flock's block spans two written lines, writes Bal Bird on both lines —
  confirmed by zooming into the real sample photos (not assumed): "II" and
  "Total" are NOT the same figure in general, and both lines of a two-line
  block repeat the same numbers verbatim. The model now reads each
  appearance independently into `eggs_total_readings`/
  `bird_population_readings`; if they disagree, the row is flagged with
  both readings spelled out directly in `flag_reason` (e.g. "eggs_total
  readings disagree: 6270, 6270, 8679") — verified against the real
  `insertDailyProductionRow` path on a local DB, both the disagreeing case
  (correctly flagged, reasons in-place) and the agreeing case (correctly
  left clean). These readings are diagnostic-only — they do NOT change
  what gets saved to `eggs_total`/`bird_population`, matching this
  system's standing rule of flagging for review rather than silently
  picking between disagreeing reads.
- **Page checksum:** the register's own subtotal row (previously read only
  to know where a table ends, never for its own figure) is now captured
  into `table_subtotals`; the app sums every flock's `eggs_total` and
  compares against the page's own subtotal, flagging every row from the
  upload on a mismatch. Deliberately does **not** auto-trigger a
  second-pass recheck on its own (`impliedFields` in `reextract.ts`
  explicitly excludes it) — a page-wide sum mismatch doesn't point at any
  one flock's field, so auto-rechecking every flagged row on the page would
  be expensive without being any more likely to land on the actual culprit
  than owner review.
- **Automatic second pass:** reuses the existing batched
  `reextractFlaggedFlocks` mechanism (built in increment 2) rather than a
  new one — `impliedFields` now recognizes the two readings-disagreement
  reason strings and maps them to the right field, so a disagreeing row
  automatically joins the same batched recheck call as any other flagged
  field. **Scope cut, stated plainly:** the owner asked for this second
  pass to run "cropped, at higher resolution." That part is NOT
  implemented — doing it properly needs the model to return approximate
  bounding-box coordinates for each flock block (a new capability with no
  way to verify accuracy without live testing against the real vision API,
  which this environment has no credentials for) plus a new image-cropping
  dependency. The recheck re-sends the full photo, same as it already did
  for every other flagged-field case. Flagged as a real follow-up, not
  silently dropped.
- **Compression settings:** `compressImageForUpload`'s defaults were
  1600px/0.82 — shrinking a two-page-spread photo's already-small
  handwritten digits before the model ever saw the page. Bumped to
  2000px/0.9. Checked against two real sample photos: both are already
  under 2000px on their long edge (no upscaling triggered), and a
  from-scratch resize+recompress at the new settings stayed under 0.5MB,
  comfortably inside the existing 7MB client-side / 8MB server-side limits.
- **Few-shot digit examples:** two crops from an already-reviewed sample
  page (BAB-2 and BAB-4/5 rows, chosen after visually confirming they
  contain clean, unambiguous 3s, 8s, 1s, and 7s) are sent as extra image
  content in every extraction call, with neutral factual captions ("this
  row reads 8940... this row reads 3, 24...") rather than asserted
  stroke-shape descriptions that couldn't be independently verified.
  Embedded as base64 constants in `fewShotExamples.ts`, not read from disk
  at runtime — nothing else in this codebase reads a bundled file inside a
  serverless function, and relying on Next.js's file-tracing to correctly
  include an `fs.readFileSync`'d asset would be a new, unverified
  assumption; a base64 literal is unambiguously part of the compiled
  module. Round-trip verified (decoded the embedded constants back to JPEG
  bytes and confirmed an exact byte match against the source crops).

**What could not be verified here:** every prompt change, the few-shot
examples' actual effect on read accuracy, and the retry/reject flow's
behavior against a REAL runaway response all depend on the Anthropic
vision API, which this sandbox has no credentials for. What COULD be
verified directly was verified directly (dedupe math against both a
simulated repeating-loop and a simulated varying-hallucination case, the
prefix normalization against every reported garbled form, the disagreement
flagging and checksum-reason wiring against a live local database) rather
than reviewed by inspection alone. The next real upload is the first true
test of the prompt-level changes.

## Phase 3 increment 9: near-zero false flags — page-checksum rebuild, bal-bird chain, digit evidence (2026-09-28)

**Context:** a full page of 10 correct flocks came back with all 10
flagged. The owner was explicit: flags must mean "a human should look",
not "the app got confused by its own arithmetic" — and handed over
verified ground truth from three real register pages (2026-08-01/02/03,
including exact subtotal rows) as test fixtures, plus a diagnosis to
confirm or refute. All of section 2's fixtures now live as literal
values in a verification script run against this migration and the real
`insertDailyProductionRow`/`checkBalBirdChain`/`checkPageChecksums` code
(not reimplemented for the test) — see the 8-case output this shipped
with. No schema change was strictly required for the checksum rebuild
itself, but two were for the other half of this increment (see below).

**Where the 71850 false-positive number actually came from (owner asked
for this explicitly):** the MODEL, not this app's summing code. The
previous increment's `table_subtotals` had no per-section tagging, so
`app/upload/actions.ts` summed every subtotal entry together and compared
against every flock together. On the real Aug 3 page, the model correctly
read the main section's subtotal (56070) but, for the continuation
section, read a stock-ledger carry-forward line (15780 = 14490 + a 1290
carry) instead of the actual subtotal row one line above it — the app then
mechanically summed 56070 + 15780 = 71850 and compared it against the true
flock sum (70560), correctly-per-its-own-math but on a wrong input. Fixed
two ways: (1) the prompt now spells out the full page layout — main/
continuation tables, the ledger below each subtotal row with concrete
examples (`(+) 185550`, `Buy (−) 216300`, tray counts), Feed Bag Stock
boxes, Chicks rows, bleed-through — and tells the model to read ONLY the
row directly beneath the last flock, never anything below it, never
compute or invent a figure; (2) even if the model still misreads a
subtotal, `pageChecksum.ts` now compares each section's subtotal ONLY
against that section's own flocks (each flock and subtotal explicitly
tagged `section: "main" | "continuation"`), so a bad read in one section
can no longer implicate the other's correct flocks. Verified directly:
feeding the exact 56070/15780 pair back in isolates the finding to the
continuation section alone (main: zero findings) — the old code would
have flagged all 10.

**A page issue is a property of the page, not a flock.** New table
`daily_production_page_issues` (migration 0015) gives page-level checksum
findings their own flagged/reviewed/deleted lifecycle, mirroring every
other register in this schema, shown once as a banner at the top of
`/flagged` and on the upload result — never copied onto every flock row.
Mortality/feed-bag subtotal mismatches are exact checks (same tier as
eggs); a bal-bird subtotal mismatch is informational-only with a ±2
tolerance (verified: Aug 3's real subtotal, 71207, is one off the true sum
71208 — a normal register rounding/carry, not a flag) and never triggers a
page issue by itself, since bal_bird already gets a far more precise,
per-flock check below. When a mismatch traces to exactly one flock's
plausible digit substitution, that flock is named in the banner.

**Bal-bird day-to-day chain (owner-verified: held exactly for all 10
flocks, Aug 2 → Aug 3): `bird_population[today] = bird_population[prev
day] − mortality[today]`.** `lib/extraction/balBirdChain.ts` is a pure
function implementing the owner's exact four-way rule: match; auto-correct
today's figure to the chain-expected value ONLY when that value's implied
HD corroborates today's written HD within 0.15 points (the one place this
whole pass ever auto-applies a value, and only bal_bird, never eggs);
flag the PREVIOUS day's row with a suggestion (never auto-rewritten) when
today's own reading is what actually corroborates written HD instead;
otherwise flag today's row naming the previous day's entry as the likely
culprit rather than the old, misleading "increased" message that blamed
whichever row happened to be newer. Verified against the exact Aug 3
fixtures: BAB-3 (misread 6894) auto-corrects to 6394 with the identical
80.70%-vs-80.7% corroboration in the brief; BAB-1 keeps today's correct
8582 and flags *Aug 2's* stored row with suggestion 8588, reproducing the
brief's own corroboration arithmetic (71.66%, 71.26%) exactly. The SQL
"bird_population increased" rule is suppressed on today's row specifically
in the flag-previous case (`suppressBirdPopulationIncreaseFlag`), since
blaming today's row is exactly the old bug.

**Digit evidence, shared by both of the above plus repeated-reading
disagreement:** `lib/extraction/digitEvidence.ts` — confusion-pair digit
substitution (3↔8, 1↔7, 5↔6, 4↔9, trailing zero dropped/added) plus a
tray-of-30 divisibility check and HD-tolerance scoring, all pure and unit
tested. Reproduces the brief's Aug 1 BAB-9 case exactly: `315` → unique
candidate `3150` (the only substitution divisible by 30), returned as a
**suggestion only** — eggs are never auto-corrected regardless of how
confident the candidate looks, only shown in the flag text, even when (as
in that case) the written HD used for corroboration is itself wrong. When
the three egg-column readings or two bal-bird-line readings disagree,
`writeDailyProduction.ts` now names which one the evidence prefers instead
of just listing them.

**Standing question for the owner, stated as such rather than assumed:**
every egg figure across all three fixture pages (30 flock-days) and every
subtotal was divisible by 30 — treated here as a **soft** signal
(triggers the candidate search, never forces a value, never auto-corrects
eggs) pending confirmation that this farm always counts eggs in whole
trays of 30. If confirmed, later work could reasonably lean on it harder.

**Missing written HD% is no longer a flag** (Rule 4 in
`fn_validate_daily_production`, migration 0015, same OUT-parameter shape
as 0014 so `CREATE OR REPLACE` applies) — `hd_percent` is the generated,
app-calculated figure and doesn't depend on the supervisor having written
one; `hd_percent_written` is a cross-check only, per the owner's framing
("correct eggs and correct bal bird are what matter most").

**Thumbnail clipping on `/flagged` (owner report: thin strip visible,
large blank area below, iPad Safari):** not reproducible in Chromium here
at any width tested — the image rendered at full, correctly-proportioned
size every time, the same "real bug on Safari, absent in Chromium" pattern
as this project's date-filter bug two increments ago. Replaced the
`max-height` soft-cap approach with the standard, most defensive
responsive-image pattern (`width: 100%; height: auto; object-fit:
contain`) rather than iterating on the max-height version blind. Could not
confirm the fix against real WebKit — flagged here rather than implied
tested, matching this project's own established practice for this exact
class of bug.

**Verification approach, in full:** every pure function
(`digitEvidence.ts`, `balBirdChain.ts`, `pageChecksum.ts`) is independently
unit tested with no API or DB dependency. The three DB-dependent brief
test cases (1-3) were run against the real `insertDailyProductionRow` and
a real local Postgres 16 instance with this migration applied, seeding
actual Aug 2 rows and running the actual Aug 3 upload-time logic
end-to-end — not reimplemented or mocked. All 8 of the brief's section-7
cases produced the exact expected output; see the increment's report for
the full transcript. **What remains genuinely untested:** the prompt
rewrite's actual effect on the model's reads, the few-shot examples, and
the thumbnail CSS fix against real Safari — all require live access this
sandbox doesn't have (no ANTHROPIC_API_KEY, no WebKit browser reachable
through the network policy here). The next real upload is the first true
test of the prompt-level changes.

**Follow-up, same day: owner confirmed the tray-of-30 question** ("a tray
of egg sold is of 30 eggs per tray"). Fixing the answer surfaced a real
gap in the increment above: the tray-of-30 signal was only ever consulted
*inside* the readings-disagreement and digit-substitution-suggestion
checks — a consistently-misread eggs figure (all three column copies
agreeing with each other on the same wrong number, e.g. "315" read the
same way three times) had no disagreement to catch it and sailed through
un-flagged, even though the brief's section 4.2 explicitly asked for
`eggs % 30 != 0` to be its own standalone flag-and-suggest trigger.
Fixed: `writeDailyProduction.ts` now flags any saved `eggs_total` that
isn't a multiple of 30 on its own, calling `suggestEggsCandidate` for a
suggestion — still never auto-corrected, same as every other eggs
suggestion in this pass. Verified against the Aug 1 BAB-9 fixture with
all three readings set to agree with each other (315, 315, 315 — the
harder, more realistic version of that test case, since a consistent
misread naturally reproduces itself across repeated reads): now flags
with "eggs_total 315 is not a multiple of 30 ... — suggested: 3150"
independent of whether HD% also happens to catch it. `impliedFields`
maps the new reason text to `eggs_total` so it joins the same automatic
second-pass recheck as every other localized field flag. Prompt wording
and code comments updated from "typically"/"a soft signal, not a hard
rule" to stating the trays-of-30 convention as owner-confirmed.

## Phase 3 increment 10: stop finding a new bug every photo — explicit staged pipeline (2026-09-29)

**Context:** the owner's own words: "stop finding a new bug every time a
new photo is uploaded." Four real register days (Aug 1-4) had each
surfaced a *different* mistake, and the pattern behind all of them was
the same four categories repeating in new disguises — row
misclassification, column misidentification, single-digit misreads, and
checksum/derived-value ordering bugs. The brief asked for two things at
once: fix all 10 named bugs from those four days, AND restructure the
code so the categories can't keep recurring, not just patch each
instance. Full ground truth (all 4 days, written subtotals included) was
supplied as verified test fixtures.

**The core structural change: an explicit 3-stage pipeline
(`lib/extraction/pipeline.ts`).** Bug 8 (checksum computed before
corrections were applied, producing residual false mismatches) turned
out to be a symptom of a deeper problem: there was no enforced order
between "read a flock's own numbers," "cross-check against the previous
day," and "cross-check against the page's own subtotal" — different call
sites could, and did, run these in whatever order the code happened to
be written. Fixed by making the order a type-level guarantee, not a
convention: `resolveFieldsLocally` (stage 2, per-flock, no DB) returns a
`LocallyResolvedFlock`; `applyChainCorrections` (stage 3, needs the
previous day's saved row) takes that as its ONLY input and returns a
`ResolvedFlock`; `applyPageChecksum` (stage 4, needs every flock on the
page) takes `ResolvedFlock[]` as its ONLY input. Stage 4 cannot compile
against raw extraction data or against stage 2's output — the checksum
literally cannot run on pre-correction numbers anymore. `app/upload/actions.ts`
was rewritten to call the three stages in sequence, section-by-section.

**The 10 bugs, what changed:**
1. **Aug 1 BAB-9 dropped-zero eggs+HD** — covered by the standalone
   tray-of-30 flag+suggest (already existed from the increment 9
   follow-up); re-verified via the general digit-substitution logic, not
   against the original page's exact digits (not in hand this increment
   — see "what's still unverified" below).
2. **Aug 2 BAB-1 8↔3 bal-bird misread** and
3. **Aug 3 BAB-3 8↔3 bal-bird misread (auto-corrected)** — unchanged
   logic (`balBirdChain.ts`), re-verified with a fresh synthetic 8↔3 case
   built the same shape as the real one (previous bal bird − mortality =
   expected; extracted figure is a plausible misread of expected; HD
   corroborates) — auto-corrects.
4. **Aug 3 & 4 ledger-line read as the continuation subtotal** — root
   cause fixed structurally, not just re-flagged: `pageChecksum.ts` now
   has `looksLikeGenuineSubtotal()`, the row-signature test made code
   (genuine subtotal = bal_bird AND hd_percent both present, same shape
   as a flock's own row; a ledger line has neither) — applied as a
   model-independent filter before ANY subtotal is used for a checksum
   comparison. The extraction prompt (`dailyProduction.ts`) also gained
   an explicit "ROW-SIGNATURE TEST" section so the model itself is told
   the same rule — untested against the live model (see below), but the
   code-side filter holds regardless of whether the prompt succeeds.
5. **Aug 4 BAB-1 eggs 6080 vs true 6030** — re-verified against the
   *exact* real coincidence the owner reported: BAB-4's correctly-read
   5880 has its own digit-substitution candidate (5830) that happens to
   close the identical section-sum gap as BAB-1's actual misread. A
   naive "find the one flock with a matching candidate" trace would see
   TWO candidates and correctly refuse to guess — which meant the
   brief's own claim that this "worked" would not have reproduced under
   my first implementation. Fixed by moving all three of the owner's
   auto-correct conditions (exact section-sum match, divisible by 30, HD
   within tolerance) into `traceEggsMismatch` as a two-tier filter, so it
   disambiguates on evidence (5830 fails divisibility; 6030 passes both
   extra conditions) rather than just "first exact match wins."
6. **4 flocks with a phantom 3rd eggs reading = that row's own Bal
   Bird** — fixed at the root: the extraction schema's `eggs_total_readings`
   3-element array (an "I"/"II"/"Total" slot) is gone entirely, replaced
   with a single `eggs_ii` field, because "I" is confirmed always blank —
   there is no more empty slot for the model to fill with a nearby
   number. Belt-and-suspenders: `pipeline.ts` stage 2 also discards any
   `eggs_ii` reading that coincidentally equals that row's own mortality,
   feed_bags, or bird_population (the same-value collision guard, Part
   B.2 below) before it's used for anything.
7. **Aug 4 BAB-1 mortality read as its own feed_bags value (18 not 3)** —
   new module `mortalityFeedSwap.ts`: detects mortality == feed_bags as a
   possible column swap, derives the true mortality independently from
   the bal-bird chain (previous day's bal bird − today's bal bird), and
   auto-corrects only when that derived value is sane (0-30) — this
   check runs BEFORE the bal-bird chain check in stage 3, specifically so
   a wrong mortality can't also cause the chain to misfire and blame the
   PREVIOUS day's row for a discrepancy that was actually today's
   mortality miscolumn. Verified this ordering matters with a direct
   contrast test (see fixtures): running the chain first on the
   unswapped mortality misfires; running it after the swap fix doesn't.
8. **Checksum computed before corrections applied** — fixed structurally,
   see above; no longer possible to call stage 4 on pre-correction data.
9. **Page-issue banners duplicating on re-upload** — `upload/actions.ts`
   now soft-deletes every open `daily_production_page_issues` row for
   that farm+date at the start of every upload transaction, unconditionally
   (even when the new upload turns out clean), before inserting anything
   new — no schema change needed, `daily_production_page_issues.deleted_at`
   already existed from increment 9.
10. **`/flagged` thumbnail clipped strip** — the CSS fix from increment 9
    (`width:100%; height:auto; object-fit:contain` on `.flagged-photo-thumb`)
    is still in place and applied consistently at all 4 usage sites
    (`app/flagged/page.tsx` x2, `components/FlaggedProductionSection.tsx`
    x2) — not reproducible in Chromium in either increment, and this
    sandbox has no way to test against real Safari. Stated plainly, not
    claimed fixed.

**Part B audit (row-signature / column-mapping), findings:** grepped
every place the codebase classifies a table row or maps a column to a DB
field. `section_subtotals` (via `looksLikeGenuineSubtotal`) is the only
row-classification point in the pipeline — no second instance found
elsewhere. Column-mapping collision risk was likewise isolated to the
single extraction path; the same-value collision guard (stage 2: an
`eggs_ii` reading equal to this row's own mortality/feed_bags/bird_population
is discarded as a likely copy-from-the-wrong-cell) is the one general
defense this increment adds, on top of the schema-level fix for bug 6's
specific case.

**Migration 0016** (`db/migrations/0016_more_auto_correction_columns.sql`,
applied): `daily_production.mortality_original`, `daily_production.eggs_total_original` —
same "never lose the original value" pattern as `bird_population_original`
(migration 0015), one column per auto-correctable field so multiple
corrections on one row don't collide over which field an "original"
belonged to. Run order: after 0015 (already applied), no other
dependency.

**Synthetic adversarial fixtures (Part B.4, owner's own request):** 28
cases written against the actual pipeline functions (not reimplemented),
covering every named confusion pair (3↔8, 1↔7, 5↔6, 4↔9), both trailing-
zero directions, a same-value column-swap case, a combined mortality-swap
+ bal-bird-chain interaction with an explicit before/after contrast
proving the stage-3 ordering guarantee actually matters (not just
"nice to have"), and three property-based checks (correct data produces
zero page issues; no flock's eggs_total changes when nothing disagreed;
no two fields on one row share a value unless the inputs genuinely did) —
all 28 pass. Re-ran bugs 3-8 above as their own targeted cases against
the exact real numbers quoted in the brief. Bugs 1-2 are covered by the
same underlying (already-tested) logic but not against those two days'
original exact digits, which weren't available in this increment's
context — noted honestly rather than assumed passing.

**What remains genuinely untested — this sandbox has no live Anthropic
API access and no real Safari:** the prompt-level ROW-SIGNATURE TEST and
COLUMN-SWAP WARNING wording's actual effect on the model's own reads; the
`eggs_ii` schema change's effect on what the model reports; and the
`/flagged` thumbnail CSS against real Safari (only re-confirmed present
in source, not re-tested visually). Everything else in this entry was
verified by running the real code — pipeline stages, digit-evidence
scoring, chain/swap/checksum logic — against literal fixture values, not
by inspection alone. The owner's tray-of-30 confirmation ("a tray of egg
sold is of 30 eggs per tray") was already given in the turn immediately
before this brief — not re-asked here.

## Phase 3 increment 10 follow-up: the bug-6 collision guard was one-directional (2026-09-30)

**Context:** first real production upload after increment 10 (a fresh Aug
1 photo, after both PRs merged to `main`) immediately produced a false
`bird_population readings disagree: A, B` flag on 3 flocks (BAB-8/9/10)
where A and B were each individually CORRECT — just two different fields
(`eggs_total` and `bird_population`), not two readings of one field. A
4th flock (BAB-4) showed the same message with two numbers that matched
neither field on its own row — not conclusively diagnosed (see below).

**Root cause, confirmed by reading the deployed code (commit `c21b1be`
on `main`, merge of `db10608` — no drift from what increment 10 shipped):**
the collision guard added in increment 10 for bug 6 (`resolveFieldsLocally`,
`lib/extraction/pipeline.ts`) only ever ran in one direction — it
strips a spurious `eggs_ii` reading that coincidentally equals
`mortality`/`feed_bags`/`bird_population`. It was never mirrored onto
`bird_population_readings`, which was still taken completely at face
value: whatever the live model's tool-call JSON put in that array
(`toolUse.input as ExtractionResult` has no runtime validation) flows
unchanged through `dedupeByNormalizedLabel` — which only drops exact-
repeat rows, never merges fields across different flocks — straight into
the two-line disagreement check. So when the model's own
`bird_population_readings` array for a row contained `[eggs_total's own
value, the real bird_population value]` instead of two genuine Bal Bird
line-reads, the code compared them as if they were competing readings of
one field, and (correctly) picked the real one as "looks right" while
still wrongly flagging the row — bug 6's exact failure mode (a value
from a different column bleeding into a multi-reading array slot),
recurring in the un-guarded mirror direction. Reproduced with a
regression test using BAB-8/9/10's literal real numbers against the
actual deployed function before any change — confirmed it fails
(produces the exact reported flag text) on the current code, then
passes after the fix, without silencing a genuine two-line disagreement
(control case: two real, non-colliding readings still flag).

**Fix:** `bird_population_readings` entries are now filtered through the
same collision principle before being compared to each other — a value
matching `mortality`/`feed_bags`/`eggs_total`/`eggs_ii` on the same row
is discarded (with its own quiet flag note, mirroring the existing
`eggs_ii` guard's note) rather than treated as a legitimate second
Bal Bird line. Only `lib/extraction/pipeline.ts` changed — no HD%,
checksum, or chain logic touched.

**Not resolved, stated plainly:** BAB-4's two reported numbers (7280,
9708) matched neither eggs_total nor bird_population on that row per the
owner's report — this fix only catches a same-row collision against
`mortality`/`feed_bags`/`eggs_total`/`eggs_ii`, and without that row's
extracted mortality/feed_bags in hand it isn't possible to say from here
whether BAB-4 is the same root cause or a distinct one (e.g. genuine
model hallucination unrelated to any real number on the page). Needs
either that row's full raw extraction or, ideally, the actual model
response logged at upload time — neither available in this sandbox.

## Phase 3 increment 10, second follow-up: production crash + a self-correction wrongly shown as a flag (2026-09-30)

**Issue 1 — production crash, `TypeError: a is not iterable`.** Reported
against Vercel runtime logs on the deployment carrying the collision-guard
fix above, logged as `[upload] extraction call failed`. That log line is
produced by exactly one catch block (`app/upload/actions.ts`, around the
`extractDailyProductionSafely` call) — tracing its call graph rules out
the collision guard itself: `resolveFieldsLocally` never runs until
*after* extraction has already succeeded, so nothing in that stage-2
function is reachable from this crash. The real site: `extraction.flocks`
comes from `toolUse.input as ExtractionResult` (`lib/extraction/dailyProduction.ts`)
— an unchecked cast, no runtime validation — passed straight into
`dedupeByNormalizedLabel(extraction.flocks, ...)` (`lib/extraction/flockMatch.ts`),
which does a bare `for (const row of rows)` with no check that `rows` is
actually an array. A malformed or partial model response (missing or
non-array `flocks`) throws exactly `TypeError: X is not iterable` there —
reproduced directly: `dedupeByNormalizedLabel(undefined, ...)` throws
`TypeError: rows is not iterable` against the unmodified function, same
shape as the minified production trace (`a is not iterable`). Fixed:
`dedupeByNormalizedLabel` now returns `[]` for non-array input instead of
throwing; `extractDailyProductionSafely`'s `attempt()` additionally
treats a non-array `extraction.flocks` as a retry-eligible failure (same
bucket as "too many rows"), not a silent empty success, so a malformed
response still gets the existing retry-then-reject treatment instead of
surfacing as a confusing "0 flocks found". `pipeline.ts`'s
`birdPopulationReadings` handling was also hardened the same way as a
precaution (same class of unchecked model-controlled input) — this was
**not** the confirmed cause of this specific crash, stated plainly rather
than implied fixed. Regression test (deleted after use, per this
codebase's established scratch-script pattern): `dedupeByNormalizedLabel`
called with `undefined`/`null`/`{}`/a string/a number all previously threw,
now all return `[]`; a genuine two-row array still dedupes correctly.

Also fixed, per the report: the catch block around the extraction call
previously discarded the real error's `detail` entirely, so an actual bug
looked on screen identical to an ordinary "the model couldn't read this
photo" outcome. It now always includes `technicalDetail` (matching the
"database write failed" branch's existing pattern) and the friendly
message no longer implies it's about photo quality. **Not something a
code change can fully address, stated plainly:** the HTTP 200 status
itself is inherent to how Next.js Server Actions work — an action that
catches its own error and returns a normal `UploadOutcome` object (rather
than letting the exception escape uncaught) completes as an ordinary
transport-level success by design, the same way the *legitimate* failure
paths (a truly unreadable photo) need to for the UI to render gracefully.
Distinguishing "a bug" from "the model couldn't read this" now happens in
the payload (`technicalDetail`), not the HTTP status, since changing the
status would require *also* breaking the graceful-degradation behavior
every other failure in this same catch block depends on.

**Issue 2 — a working collision-guard catch was shown as a flag instead of
a quiet note.** Verified against `daily_production` for BAB-10,
2026-08-01: `flagged: true` on a row whose saved `eggs_total`/`bird_population`
were both correct — the collision guard had discarded a spurious extra
reading and the row was otherwise clean. Root cause: `resolveFieldsLocally`
pushed the collision guard's own "discarded and not used" message into
`extraFlagReasons` — the same array real disagreements (eggs II vs Total,
bal-bird two-line, tray-of-30) use — so a successful self-correction was
indistinguishable from something that actually needed a human. Fixed by
giving stage 2's collision notes their own array (`collisionNotes`),
merged into the EXISTING `autoCorrectionNotes` in stage 3 (no new column —
`auto_correction_note` already exists for exactly this "informational,
row saved clean" case, per its own migration-0015 comment) instead of
`extraFlagReasons`. `upload/actions.ts` needed no changes at all: it
already joins all of `autoCorrectionNotes` into `auto_correction_note`
and passes only `extraFlagReasons` as flag-worthy reasons, so moving the
message between the two arrays at the pipeline level was sufficient.
Verified against BAB-10's real numbers (4320/6328, HD 68.20 vs
calculated 68.27): `collisionNotes` now catches the discard,
`extraFlagReasons` is empty, `autoCorrectionNotes` carries the note
through stage 3 — the row would no longer be flagged (confirmed against
`lib/records.ts`'s `/flagged` queries, which filter on `flagged` being
true) but the note still shows on the entry screen via
`ProductionEntryForm.tsx`'s existing `auto_correction_note` rendering.
Control case confirms a genuine disagreement still lands in
`extraFlagReasons` and is not swallowed by this change.

**Issue 3 — status check on a previously-reported HD-written-digit fix
(BAB-4, `hd_percent_written: 88.10` vs register's true 83.1):** no record
of this request exists anywhere it could — not in this session's history,
not in `git log`, not in this file, not anywhere in the codebase (grepped
for `hd_percent_written_original` and the literal figures), and this
account has exactly one Claude Code session on record, this one. Stated
plainly rather than assumed: **this was never implemented, and as far as
I can find, never actually received.** No `hd_percent_written_original`
column or equivalent exists; `hd_percent_written` is still written as a
single value with no original-value audit trail. Needs a fresh request
(or resending whatever channel the original one went through) to
implement.

**Commit and `main` status:** issues 1 and 2 are one commit touching
`web/app/upload/actions.ts`, `web/lib/extraction/dailyProduction.ts`,
`web/lib/extraction/flockMatch.ts`, and `web/lib/extraction/pipeline.ts`.
Given what happened last round (a commit pushed to this branch after its
PR was already merged, stranded until caught and re-opened as a fresh
PR), this one goes through a fresh PR against current `main` from the
start, merged before being reported as done — not pushed to a branch and
assumed.

## Phase 3 increment 10, third follow-up: hd_percent_written digit-accuracy pass (2026-10-01)

**Context:** a resend of a request the owner had sent once before but which
never actually reached any session on this account (confirmed absent from
git history, this file, and the only Claude Code session on record —
reported honestly as never received, not "done"). Fresh confirming
evidence this time: after both the crash fix and the BAB-10 false-flag fix
landed, only 2 of 10 flocks on the 2026-08-01 photo were still flagged,
both `hd_percent_written` gaps. BAB-4 (eggs_total 6150, bird_population
7410, hd_percent 83.00, hd_percent_written extracted as 88.10) is a
confirmed fixture — the owner independently re-read the register directly
and the true written figure is 83.1, an 8-for-3 misread one digit into
the value (mortality "3" sits on the same row). BAB-1 is the same class
of issue but explicitly NOT independently re-verified — treated as a
secondary data point only, never hardcoded as a "confirmed" fixture.

**Design, scoped exactly as requested — nothing else touched:**
`hd_percent_written` is reference-only (the GENERATED `hd_percent` column
is what every analytics query actually reads), so this uses a lighter-
touch, higher-bar rule than the other three auto-corrections: only
engages when the written/calculated gap is large (`WRITTEN_HD_LARGE_GAP_THRESHOLD
= 3.0`, well above the existing 1.0pt flag threshold, so an ordinary
moderate mismatch is left entirely to `fn_validate_daily_production`'s
existing rule, unchanged), and only auto-corrects when exactly one
digit-substitution (reusing the same confusion pairs as everywhere else
in this codebase) or ÷10/×10 decimal-shift candidate of the written value
brings the gap back into the SAME 0.2-1.0pt band that rule already treats
as ordinary rounding (`WRITTEN_HD_QUIET_BAND_MAX = 1.0`) — never a looser
standard than what's already in place. New pure functions:
`decimalDigitSubstitutionCandidates` (`digitEvidence.ts`, a sibling of the
existing integer version, operating on the fixed-2-decimal string form so
a substitution never disturbs the decimal point) and
`checkWrittenHdDigitAccuracy` (new file, `writtenHdCheck.ts`, mirrors
`mortalityFeedSwap.ts`'s style).

Wired in as a new **stage 5** (`applyWrittenHdCheck`, appended to
`pipeline.ts` — the header comment's stage list was extended to describe
it, nothing about stages 2-4's own code changed) that runs strictly
*after* stage 4, never before: eggs_total may have just been auto-
corrected by the page checksum, and the true calculated HD this check
compares against has to be computed from the FINAL eggs_total/
bird_population, not an earlier stage's. `ResolvedFlock` gained one new
field (`hdPercentWrittenOriginal`), flowing through stage 4's existing
`{...f}` shallow-copy with no change needed there. Reuses the EXISTING
`auto_correction_note`/`autoCorrectionNotes` pattern per the owner's own
instruction — the correction is a quiet, non-flagging note, not a flag,
same as every other auto-correction in this file.

**Migration 0017** (`db/migrations/0017_hd_percent_written_original.sql`,
applied locally): `daily_production.hd_percent_written_original numeric(5,2)`,
same one-column-per-correctable-field pattern as 0015/0016. Run order:
after 0016.

**`upload/actions.ts`:** one new call (`applyWrittenHdCheck(checksumResult.resolved)`
in place of using `checksumResult.resolved` directly), `hdPercentWrittenOriginal`
threaded into `insertDailyProductionRow`'s input and into the `autoCorrections`
summary array, using the same `findCorrectionNote` marker-substring lookup
already used for the other three fields. No change to the collision guard,
the crash fix, or `applyPageChecksum`/`pageChecksum.ts` at all — confirmed
via `git diff --stat`, which shows only `digitEvidence.ts`, the new
`writtenHdCheck.ts`, `pipeline.ts` (additive only), `writeDailyProduction.ts`,
and `upload/actions.ts`.

**Verification:** a **permanent** regression fixture (owner's explicit
request, a deliberate departure from this codebase's usual scratch-and-
delete verification pattern) at `web/scripts/regression-bab4-hd-digit.ts`,
checked into git rather than deleted — run with `npx tsx scripts/regression-bab4-hd-digit.ts`
from `web/`. Confirms, against BAB-4's real numbers: the calculated HD is
~83.00%; `checkWrittenHdDigitAccuracy(88.10, 83.00)` resolves to exactly
83.1; the full pipeline end-to-end (`resolveFieldsLocally` →
`applyChainCorrections` → `applyWrittenHdCheck`) produces
`hdPercentWritten: 83.1`, `hdPercentWrittenOriginal: 88.1`, zero entries
in `extraFlagReasons`, and every other field on the row untouched; and a
control case confirms an ordinary small gap is left alone entirely. All 7
checks pass. `tsc --noEmit`, `eslint`, and `next build` all clean.

**What remains genuinely untested — no live API access:** whether this
correction fires correctly against the model's actual extraction on a
fresh upload of the same photo (the stated target: all 10 flocks clean or
quiet-note-only, no flags) is unverified until that real upload happens.
BAB-1's true written figure was never independently confirmed by the
owner, so while the algorithm resolves it to 69.7 given the numbers
reported, that specific output is NOT claimed as a verified-correct
fixture, only as the general algorithm's output on unverified input.

## Phase 3 increment 10, fourth follow-up: written-HD correction picked a plausible-but-wrong value (2026-10-02)

**Context:** BAB-1's true written HD, confirmed by the owner reading the
register directly, is 68.7. The previous increment's check extracted it
as 64.7 and "corrected" it to 69.7 — itself wrong. Two distinct root
causes, traced against the real code rather than assumed from the
symptom.

**Bug 1 — 4<->8 was missing from the confusion-pair list.** 64.7 -> 68.7
is a tens-digit 4-for-8 swap; `DIGIT_CONFUSION_PAIRS` (`digitEvidence.ts`)
only had 3<->8, 1<->7, 5<->6, 4<->9 — 68.7 could never have been
generated as a candidate at all. Added 4<->8 to the shared list (it
IS shared: both `digitSubstitutionCandidates`, used by eggs/mortality/
bal-bird, and `decimalDigitSubstitutionCandidates`, used only by
hd_percent_written, read the same constant) — confirmed, not assumed,
and justified the same way the other four pairs were: real, owner-
verified evidence of this specific scribe's handwriting, which applies
regardless of which field it shows up in.

**Bug 2 — traced precisely, not accepted at face value:** the owner's
diagnosis was "picks whichever candidate it generates first, not the
closest." Checked directly against the actual shipped code
(`checkWrittenHdDigitAccuracy`) before changing anything: it required
`inBand.length === 1` — exact uniqueness within the band — not
first-match. Reproducing BAB-1 against the code as it stood BEFORE Bug 1
was fixed confirmed why: with 4<->8 missing, 69.7 was the ONLY candidate
in the ±1.0pt band, so the existing uniqueness check picked it correctly
given an incomplete candidate set — the wrong output, but not the
mechanism reported. Once Bug 1 is fixed, though, the concern becomes
real: 68.7 (gap 0.04) and 69.7 (gap 0.96) both land in the band, and the
original design would have flipped to `ambiguous` rather than picking
the closer one — safe, but not useful, and it would make the correction
rarely fire in practice now that a 4/8 confusion is recognized. Fixed by
ranking in-band candidates by distance to the calculated HD and
auto-correcting the closest one only when it beats the second-closest by
a real margin (`WRITTEN_HD_MIN_MARGIN = 0.3`) — a genuine near-tie (two
candidates within the margin of each other) still refuses to guess,
verified with a constructed exact-tie case (64.7 against a calculated
69.2, where 68.7 and 69.7 are equidistant) that correctly returns
`ambiguous`.

**Audit of the other correction functions for the same flaw, as
requested — findings, not a blanket rewrite:**
- `suggestEggsCandidate` (tray-of-30 eggs suggestion): requires a
  UNIQUE max scorer across a tiered, mostly-binary score (divisible by
  30: yes/no; HD-corroborated within 0.15pt: yes/no) — already refuses
  to guess on a tie, and a tie is intrinsically rare here because
  divisibility-by-30 is an EXACT condition (~3% of integers), not a
  fuzzy tolerance band. Left unchanged.
- `traceEggsMismatch` (page-checksum eggs auto-correction): tier 1
  requires the candidate to be the UNIQUE one that's simultaneously an
  exact section-sum match, divisible by 30, AND HD-corroborated — three
  exact/narrow conditions stacked, not one wide fuzzy band. Already
  falls back to a named-lead-only (not auto-corrected) on any ambiguity.
  Left unchanged.
- `checkBalBirdChain` / `checkMortalityFeedSwap`: neither generates a
  pool of digit-substitution candidates to rank in the first place —
  each checks one specific, derived hypothesis (the chain-expected value,
  or the implied mortality) against a narrow HD tolerance. No candidate
  pool, no analogous flaw.
- `pickBestReading` (eggs II-vs-Total, bal-bird two-line disagreement in
  stage 2): chooses between the ACTUAL reported readings (typically 2
  real values), not synthesized digit-substitution candidates, and
  already requires a unique max-scoring value.
The written-HD check is structurally different from all of these: its
final acceptance test is a WIDE, purely-distance-based tolerance window
(±1.0pt) against a candidate pool that can have 5+ members, which makes
two candidates landing in the same window a realistic occurrence — not
a rare coincidence the way an exact divisibility+sum+HD three-way
match is elsewhere. That's why closest-candidate ranking belongs here
specifically rather than as a change applied uniformly everywhere.

**Fixture:** BAB-1 added to the SAME permanent, checked-in file as BAB-4
(`web/scripts/regression-bab4-hd-digit.ts`, not renamed, not moved) —
confirms `checkWrittenHdDigitAccuracy(64.70, 68.74)` resolves to exactly
68.7 (not 69.7), the full pipeline end-to-end produces
`hd_percent_written: 68.7` / `hd_percent_written_original: 64.7`, BAB-4's
existing fixture is unaffected by the ranking change (83.1, unchanged —
confirmed, not assumed, since it was the only candidate needing a
uniqueness check with or without ranking), and the constructed near-tie
case correctly refuses to auto-correct. All 12 checks in that file pass.
Separately re-ran the increment-10 real fixtures that share
`digitSubstitutionCandidates` with the now-larger confusion-pair list
(bug 5's Aug 4 eggs ambiguity, bug 7's mortality/feed swap) as one-off
scratch checks (deleted after use, per the usual pattern) — both still
resolve identically with 4<->8 present. `tsc --noEmit`, `eslint`, and
`next build` all clean.

**What remains genuinely untested — no live API access:** whether this
now fires correctly against the model's actual extraction on a fresh
upload is still unverified. The owner's own plan is to re-check BAB-1
against the physical register once this ships, which is the appropriate
next verification step, not something this sandbox can do.

## Phase 3 increment 11: extraction_corrections — a curated library of confirmed corrections (2026-10-02)

**Context:** the model itself never changes call-to-call, but what it's
SHOWN (the few-shot examples in the extraction prompt) can — currently
two static images. Every confirmed correction this project has produced
(and will keep producing) is a labeled example of this specific scribe's
handwriting, currently used once and discarded. Owner request: log them,
periodically curate (owner + Claude, in conversation), promote the best
into the live few-shot set. Explicitly a periodic, human-curated batch
process (every 20-30 corrections, or monthly) — never automatic, never
per-upload.

**Table `extraction_corrections`** (migration 0018) — created and applied
to BOTH local Postgres and production Supabase directly (via the
Supabase MCP tools now available in this session), since the owner
explicitly asked to see the result and would verify via their own
Supabase access. Column names/types match what the owner specified
exactly, with two additions: a `CHECK` constraint on `confidence`
(`eye_confirmed`/`corroborated`) and on `status`
(`candidate`/`active`/`retired`) — value-safety, not a shape change. No
RLS, matching every other table in this schema (confirmed via
`pg_class.relrowsecurity` on `daily_production`/`farms` — all `false`;
the RLS-disabled finding stays exactly as deferred as before, untouched).

**5 seed rows inserted into production** (ids 1-5, all `status:
candidate`), confirmed via `SELECT` immediately after. One judgment call
on the data itself, flagged rather than silently made: BAB-1's row
listed two different extracted values seen across separate runs of the
same photo (84.70 and 64.70, both against a true 68.7). Kept as ONE row
(matching "insert these 5 rows" literally) with `extracted_value =
'84.70'` and the second variant captured in `note` rather than silently
dropped or turned into an unrequested 6th row — happy to split it into
two rows instead if the owner would rather have both as separate
evidence.

**The promotion mechanism — built, NOT run against any real seed row,
per the explicit instruction.** `scripts/promote-correction.ts`, manual
only, never wired into the upload flow or any automatic process.

*What "check how the existing two were cropped" actually found:* there
is no automated cropping anywhere in this codebase to match — no image
library (checked `package.json`), no row/bounding-box coordinates stored
for any upload, and the original two examples were cropped by hand,
outside any script, before ever being embedded. Auto-detecting "where on
this photo is BAB-4's row" would need OCR or stored bounding boxes,
neither of which exist — building that was out of scope and not what was
asked. So the script automates everything mechanically doable: given a
pixel rectangle (`--photo-url <url> --rect x,y,w,h`, fetched and cropped
for real via `sharp`) or an already-cropped file (`--crop <path>`), it
encodes, updates the few-shot set, enforces the cap, and updates
`extraction_corrections`' status — the human curator still decides WHERE
to crop (the actual curation judgment), same as they always have.

*Where the few-shot data now lives:* moved out of hand-written TypeScript
in `fewShotExamples.ts` into `fewShotExamples.data.json` — necessary, not
scope creep: a script safely adding/replacing/retiring entries needs a
machine-editable format; doing text-surgery with regex on a file holding
50-80KB base64 blobs inline in hand-written TS risked silently corrupting
an image blob. Verified byte-for-byte: both original images' base64 data
and both captions are identical before and after the refactor (a
scratch script compared old vs. new directly, not assumed).
`FEW_SHOT_DIGIT_EXAMPLES`'s exported shape is unchanged — nothing about
the live extraction prompt's content changed in this increment.

**The cap: measured, not guessed.** Decoded both existing images' real
JPEG dimensions (1290x270 and 1350x246px) and applied Anthropic's
published image-token formula (width×height/750): ~450-465 tokens per
image, ~500-550 tokens per example once its caption is included. Set
`MAX_FEW_SHOT_EXAMPLES = 8` (the top of the owner's own suggested 6-8
range) — at that cap, few-shot material adds roughly 4000-4400 tokens to
every single extraction call, which repeats on every upload (unlike a
one-time cost), hence enforcing a real cap rather than letting the set
grow unbounded. "Weakest/least-representative" eviction is a curation
judgment call, not something the script infers — `--replace <name>`
requires the curator to say which one, and the script marks that
example's source correction row `retired` when it was itself a promoted
one.

**Mechanism proven end-to-end — using scratch data, not the real seed
rows, then fully reverted.** All testing ran against local Postgres only
(confirmed `DATABASE_URL` was unset in the test shell throughout —
production Supabase was never touched by any test run, verified after
the fact with a direct `SELECT` showing all 5 real rows still
`candidate`/`promoted_at: null`). Tested, against real image bytes (the
existing `docs/sample-registers/sample-3-single-page-7-7-26.jpg`, served
over a real local HTTP connection so the script's actual `fetch()` +
`sharp` crop code path ran for real, not a mock):
- `--dry-run` against a real seed row (id 1): fetched, cropped, encoded
  for real, printed the exact would-be diff, confirmed via `git diff`
  and a direct DB query that NEITHER the data file nor the row changed.
- A real (non-dry-run) promotion against a throwaway scratch row:
  caught a genuine bug this way — `correctionId` was written as the
  string `'6'` instead of the number `6`, since `pg` returns `bigint`
  columns as strings by default; fixed with an explicit `Number()` cast,
  re-verified.
- `--replace`: correctly retired the old example's source row and
  activated the new one.
- The cap refusal (9th example without `--replace`) and the
  already-promoted refusal (re-promoting an `active` row) both fire
  correctly.
All scratch rows deleted and the data file restored to its clean
2-example state before committing anything — confirmed via `git status`
showing only the intended new/changed files.

**New dependency: `sharp` (devDependency only).** Checked before adding:
`npm audit` flags a "high" severity sharp-related finding, but it's
`next/node_modules/sharp` — Next.js's own OWN nested, pre-existing copy
(confirmed via `package-lock.json` diff — no version of `next`,
`postcss`, or any other pre-existing package changed), unrelated to this
addition. The `sharp@0.35.5` this increment installs at the top level is
already past the vulnerable range (`<=0.35.4-rc.0`). Never imported by
anything the Next.js app itself bundles — only by the standalone
promotion script — confirmed via a clean `next build`.

**What remains genuinely undone, stated plainly:** `source_photo_url` /
`crop_image_url` are `NULL` on all 5 seed rows — the real Supabase
Storage URLs for those historical uploads weren't available in this
session, so promoting any of them for real will need either those URLs
or an already-cropped file supplied directly. No seed row has been
promoted; that's explicitly the owner's call. Ongoing inserts of new
`candidate` rows are the owner's/Claude-in-chat's own responsibility
going forward, per the request — nothing here needs to change for that.

## Phase 3 increment 11, follow-up: production regression — corrupted few-shot base64, real root cause (2026-10-02)

**Context:** every upload started failing with a real Anthropic API 400,
`messages.0.content.3.image.source.base64: invalid base64 data`.
`content.3` traced (via `dailyProduction.ts`'s actual content-array
construction — uploaded photo @0, prompt text @1, then
`FEW_SHOT_DIGIT_EXAMPLES` flattened as `[text,image,text,image,...]`
starting at 2) to the FIRST few-shot example's IMAGE block —
`DIGITS_3_VS_8`, one of the two images moved into
`fewShotExamples.data.json` in the previous increment.

**What I checked and ruled out, with evidence, before finding the real
cause — the owner's suspected mechanisms weren't it, and it's worth
recording why:**
- Not Vercel-build-specific bundler corruption: decoded the base64 from
  the file straight off `main` (via `git show`, independent of my local
  working copy) — invalid on its own terms (see below), so the bundler
  was never involved.
- Not a build-vs-source divergence: ran a real local `next build`
  (Turbopack) and diffed the ACTUAL bundled chunk's base64 string against
  the source file, character index by character index — byte-identical.
  So Turbopack's JSON bundling itself is not at fault, at least not in a
  way reproducible outside Vercel — this doesn't fully rule out something
  Vercel-specific, since direct access to the actual Vercel deployment
  bundle/logs to check that specifically was unavailable this session
  (Vercel API returned 403 — "re-authenticate to scope 'yashfarm'" — a
  real tool-access limitation, stated plainly rather than worked around
  silently).

**The actual root cause, fully proven:** the script that originally
migrated these two images out of hand-written TypeScript into JSON used
`.replace(/\s|"|\+/g, "")` to strip the quote marks and `+` OPERATORS
that joined the original multi-line string literal — but `+` is also one
of the 64 valid characters in the base64 alphabet, and that same regex
stripped every literal `+` that happened to appear INSIDE the actual
image data too, with no way to tell the two apart. Proven by re-deriving
the TRUE value directly (actually executing the original file's real
string concatenation via `new Function(...)`, not regex-parsing the
source text a second time) and diffing it against the shipped JSON
value: first divergence at character 501, a `+` present in the true
value and silently missing from the shipped one — the same pattern
repeated throughout both images. This is exactly why the previous
increment's "byte-identical" verification passed: it compared my OWN
regex extraction against itself (old TS parsed with the regex vs. new
JSON built from the same regex), never against the images' true values,
so an extraction bug present in both comparison sides was invisible to
it. Confirmed the practical effect: the corrupted strings were 2
characters short of properly-padded base64 (length % 4 == 2 both times,
not the required 0), which Node's own lenient `Buffer.from(str,
"base64")` tolerated — silently dropping the leftover characters and
producing a plausible-looking JPEG with a valid start marker but a
missing/wrong end marker (`ff fd` instead of the correct `ff d9`) —
while Anthropic's own stricter validator correctly rejected the whole
string outright, on every single call.

**Fix:** regenerated `fewShotExamples.data.json` from the TRUE
concatenated values (not re-parsed from source text a third time).
Verified three independent ways before trusting it: (1) base64 length is
now a clean multiple of 4 and matches the strict base64 regex shape for
both images: (2) both decode to a JPEG with a correct end-of-image
marker, not just a start marker; (3) both round-trip through `sharp`
(a real image decoder, not magic-byte inspection) to their known correct
dimensions, 1350x246 and 1290x270 — the exact numbers measured back when
the token cap was first derived. Directly simulated the actual reported
failure: built the real 6-block content array `dailyProduction.ts`
constructs and ran `sharp` against `content[3]` specifically — decodes
cleanly now.

**The safety net — built as two layers, and the "build-time" claim
verified rather than assumed:**
1. `lib/extraction/fewShotExamples.ts` now validates every example's
   base64 shape (strict regex + length%4==0) and, for JPEGs, its
   start/end markers, at MODULE LOAD — throwing immediately if either
   fails. Checked directly, not assumed, whether this alone would have
   caught the incident before deploy: it would NOT — a deliberately
   corrupted version of this file still passed a real local `next build`
   with exit 0, since Turbopack's build tracing does not eagerly
   evaluate a traced module's top-level code. Said so honestly in the
   code comment rather than leaving the original, wrong "fails the
   BUILD" claim in place.
2. The actual pre-deploy gate: `scripts/verify-fewshot-images.mjs`,
   wired as `package.json`'s `"prebuild"` script — npm runs `prebuild`
   automatically before `"build"` (`next build`) on every `npm run
   build`, which is exactly the command Vercel's own build step invokes,
   framework-agnostic, no CI config needed (this repo has none — checked,
   no `.github/workflows` exists). Uses `sharp` for a real image decode
   of every example, strictly stronger than a magic-byte check. Verified
   end-to-end, not assumed: corrupted the data file, ran `npm run build`
   directly, confirmed it exits 1 from the `prebuild` step BEFORE `next
   build` ever starts printing its own output; restored the correct data,
   confirmed `npm run build` completes normally.

**Scope discipline:** touched only `fewShotExamples.ts`,
`fewShotExamples.data.json`, `package.json` (one new `prebuild` line),
and the new verification script — confirmed via `git status`, nothing
else in the corrections-library work (migration 0018, the seed rows,
`promote-correction.ts`) was touched.

## Phase 3 increment 12: unvalidated mortality corrupted a correct bal-bird reading; a saved correction didn't match its own note (2026-10-03)

Two bugs reported together by the owner, both verified directly against
the physical register and the production database before any fix was
written — not inferred from the code.

### Bug A: mortality fed into the bal-bird chain unvalidated, corrupting a correct reading

**The report, confirmed against the register:** BAB-6, 2026-08-06 (row
id 237). True mortality is 3; the model extracted 8 (a classic 3<->8
digit confusion). True `bird_population` is 9680 — the model actually
read this correctly. What's stored in production: `mortality: 8`,
`bird_population: 9675` (wrong, corrupted), `bird_population_original:
9680` (the TRUE value, lost), an `auto_correction_note` describing a
"correction" that was actually a corruption, `flagged: false`. The
page's own written main-section mortality subtotal is 28; the other 6
flocks' mortalities (3+6+2+3+6+5) sum to exactly 25, so 25+3(true)=28
matches the register exactly, while 25+8(extracted)=33 — a
checksum-traceable gap of 5, unique to BAB-6 (confirmed: no other
flock's mortality has a digit-substitution candidate that also closes a
gap of 5).

**Root cause, traced, not guessed:** the day-to-day bal-bird chain
(`balBirdChain.ts`) computes `expected = previousBalBird − todayMortality`
and auto-corrects `bird_population` to `expected` whenever that value's
implied HD corroborates the written HD. With mortality wrong (8), the
chain computed a wrong `expected` (9683−8=9675) — and that wrong value
still happened to corroborate against the written HD (7140/9675=73.80%
vs written 73.7%, well within tolerance), because the written HD itself
was computed from the TRUE bird_population, not a value independent of
the error. So the chain "succeeded" purely because mortality was wrong,
and overwrote the already-correct 9680 with the wrong 9675. The page
checksum banner correctly fired ("main section: flock mortality sums to
33, page subtotal reads 28") but had no mechanism connecting a
page-level banner to a specific row, so BAB-6 stayed `flagged: false` —
a real finding with zero rows reflecting it.

**Fix — mortality gets its own earlier pipeline stage, mirroring eggs'
existing page-checksum pattern, but run BEFORE the chain ever sees
mortality, not after:**
- New module `lib/extraction/mortalityChecksum.ts`
  (`traceMortalitySectionMismatch` / `checkMortalitySectionChecksums`):
  same page-checksum-corroborated digit-accuracy approach already
  proven for eggs, reusing the same `DIGIT_CONFUSION_PAIRS` (including
  3<->8) and the same row-signature test (`looksLikeGenuineSubtotal`,
  promoted from private to exported in `pageChecksum.ts`). When exactly
  one (flock, digit-substitution-candidate) pair closes a section's
  mortality gap exactly, auto-correct. When more than one flock could
  explain it, rank by distance to each candidate flock's chain-implied
  mortality (`previousDay.bird_population − today.bird_population`) —
  same closest-candidate-with-margin pattern as the written-HD fix
  (`MORTALITY_CHAIN_MIN_MARGIN`, mirroring `WRITTEN_HD_MIN_MARGIN`) —
  auto-correct only with a real margin over the second-best, otherwise
  name a lead and flag that specific row rather than stay silent.
  Ranking requires EVERY candidate to have chain data (not just some),
  since partial-subset ranking would unfairly favor whichever flock
  happened to have previous-day data. Fully silent only when the gap
  truly can't be isolated to one flock at all (no chain data to
  disambiguate) — the owner's explicit instruction: an unisolable case
  must get neither a silent correction nor a misdirected flag on the
  wrong row.
- `pipeline.ts` gained a new STAGE 3 (`applyMortalityChecksum`),
  inserted between the existing per-flock stage 2
  (`resolveFieldsLocally`) and the day-to-day chain (renumbered from
  stage 3 to stage 4, `applyChainCorrections`). This is the actual fix
  for the root cause: mortality is now validated against the page's own
  written evidence BEFORE the chain is allowed to treat it as ground
  truth, so the chain can no longer "succeed" only because mortality
  itself was wrong. `applyChainCorrections` was updated to seed its
  auto-correction notes from stage 3's output and to preserve stage 3's
  TRUE original extraction (not overwrite it with an intermediate
  value) when its own mortality/feed-bag swap check also fires.
- Permanent regression fixture:
  `scripts/regression-bab6-mortality-chain.ts` (run with `npx tsx
  scripts/regression-bab6-mortality-chain.ts` from `web/`) — reconstructs
  the real 7-flock page with the real mortality figures, proves (1) the
  section-sum evidence uniquely implicates BAB-6, (2) the fixed pipeline
  corrects mortality 8->3 and the chain then finds a clean match, leaving
  `bird_population` at the true 9680, untouched, and (3) as a control,
  running stage 4 alone on the unvalidated mortality (skipping stage 3)
  reproduces the exact reported corruption — `bird_population` overwritten
  to 9675 — proving this is the real mechanism, not a hypothesis, and
  that the fix is specifically the stage ordering.

**Not done, and deliberately left for the owner's decision:** the bad
production row (id 237, BAB-6, 2026-08-06) was NOT corrected in the
database by this change. This fix stops the bug from recurring on future
uploads; it does not retroactively repair rows already corrupted before
the fix existed. The owner's own words: "I'll want to know the scope
before we decide whether existing rows need re-checking" (said about Bug
B, but the same applies here).

**What's unverified:** no live Anthropic API access this session, so the
model's own extraction behavior on a fresh real upload of this page was
not re-tested — everything above was verified against the pure pipeline
functions directly, using the real numbers from the register and the
production row, the same verification discipline used throughout this
file's prior increments.

### Bug B: a saved value didn't match its own auto-correction note

**The report, confirmed against the database:** BAB-2, 2026-08-05 (row
id 193): `bird_population: 15551`, `bird_population_original: 15579`,
`auto_correction_note: "15579 corrected to 15572: ..."` — the note
claims 15572 but the persisted value is 15551, a third, unexplained
number.

**Root cause, traced, not guessed:** the second-pass recheck mechanism
(`reextract.ts`'s `reextractFlaggedFlocks`, wired in
`app/upload/actions.ts`) independently re-extracts specific fields for
flagged flocks via a separate Anthropic call, then writes the result via
its own `UPDATE` — one that never touches `auto_correction_note`. The
day-to-day chain had already auto-corrected `bird_population` to 15572
with real corroborating evidence (matches the chain AND written HD) and
written a note saying so; the row was ALSO flagged for an unrelated
reason whose implied fields (`impliedFields` in `reextract.ts`) happen
to include `bird_population` too (several flag reasons map to it: "HD%
mismatch", "bird_population increased", "bird_population readings
disagree", "bird_population may not match the previous day's chain",
"low OCR confidence on bird_population"). The second pass re-extracted
`bird_population` blind, got 15551, and — because nothing in the
pipeline excluded an already-corroborated field from being handed to the
second pass — silently overwrote the chain's 15572 with 15551, leaving
the original note (which still says 15572) stale and wrong. Confirmed
this is the real mechanism, not merely possible in theory, by writing a
real reproduction against the actual `impliedFields`/field-set logic
(verified, then deleted per this repo's scratch-and-delete discipline).

**Fix:**
- `excludeAlreadyAutoCorrectedFields` (new export, `pipeline.ts`): the
  actual preventive fix. Before handing the second pass any implied
  field list, strips out every field that already has a non-null
  `*Original` value recorded — i.e., a field the pipeline already
  corrected with real corroborating evidence never gets silently
  re-decided by a second, independent, blind API call. Wired into
  `app/upload/actions.ts` in place of the previous unfiltered
  `impliedFields(reasons)` call.
- `assertAutoCorrectionNotesConsistent` (new export, `pipeline.ts`): a
  backstop safety net, called immediately before every DB write. For
  each of the four auto-correctable fields (mortality, eggs_total,
  bird_population, hd_percent_written), if an original value was
  recorded, it requires `autoCorrectionNotes` to contain the literal
  substring `"<original> corrected to <current>"` — the same
  note-marker convention `findCorrectionNote` already relies on
  elsewhere. Throws rather than silently writing a divergent row if a
  future code path manages to separate the note from the value again.
  This also serves as the owner's requested regression test (point 3):
  it directly encodes "the note's claimed value must equal the
  persisted value" as an executable assertion that runs on every save,
  not just in a test file.
- Re-verified `excludeAlreadyAutoCorrectedFields` against the actual
  extracted function (not a hand-duplicated copy used during
  development) with a fresh scratch test before deleting it — confirmed
  identical behavior: an implicated field with a non-null `*Original` is
  excluded, an untouched field stays recheckable.

**Production scope (point 4 — queried directly, not assumed):** every
row in `daily_production` with a non-null `auto_correction_note` was
checked field-by-field for note/value divergence across all four
auto-correctable fields — 9 rows total (6 live, 3 soft-deleted). Exactly
ONE divergence found: id 193 (BAB-2, 2026-08-05), the exact row already
reported. Every other row's note matches its persisted value exactly,
including id 237 (BAB-6, Bug A above) — that row's note IS internally
consistent with its persisted value; it's wrong for a different reason
(the chain computed the wrong value in the first place), not a
note/value mismatch. No other divergent rows exist in production as of
this check.

**Not done, and deliberately left for the owner's decision:** the bad
production row (id 193, BAB-2, 2026-08-05) was NOT corrected in the
database. Its own next day (Aug 6) built its chain on top of the actual
stored 15551 and is internally consistent with it, so this isn't
currently cascading further — but the Aug 5 row itself remains wrong in
production pending the owner's decision on whether to re-check it.

**Scope discipline:** touched `lib/extraction/mortalityChecksum.ts`
(new), `lib/extraction/pageChecksum.ts` (exported
`looksLikeGenuineSubtotal`, one docstring addition, no logic change),
`lib/extraction/pipeline.ts` (new stage 3, renumbered stages 4-6, two
new exported safety-net functions), `app/upload/actions.ts` (wired the
new stage + the recheck-field exclusion), and the new permanent fixture
`scripts/regression-bab6-mortality-chain.ts`. No schema/migration
change — this increment only reorders and validates values already
being written to existing columns.

## Phase 3 increment 13: round 2 accuracy fixes — fewer false flags, fewer silent errors (2026-10-12)

Five items from the owner's "Round 2 accuracy fixes" report, all verified
against real production numbers queried directly from Supabase on
2026-10-12, not invented ones. Permanent fixture:
`scripts/regression-round2-accuracy-fixes.ts` (36/36 passing); the two
earlier permanent fixtures (`regression-bab4-hd-digit.ts`,
`regression-bab6-mortality-chain.ts`) were re-run and one was updated to
match an intentional behavior change (see item 3 below) — both pass.

### 1. Bird transfers were flagged as "previous day looks misread"

**The report, confirmed against the database:** BAB-5 and BAB-6,
2026-08-06 -> 08-07 (ids 236/246, 237/247) — BAB-5 dropped from 10908 to
10419, BAB-6 rose from 9680 to 10160, each matching its OWN written HD
almost exactly (80.33% vs written 80.3%; 73.82% vs written 73.8%) — a real
transfer of ~485 birds between the two flocks, not a misread. The old
bal-bird chain check (`balBirdChain.ts`) had exactly one explanation for
"today's reading doesn't continue the chain, but matches its own written
HD": blame the PREVIOUS day's saved value (`flag_previous`, "Previous
day's saved bird_population looks misread..."), writing a suggested
replacement onto that other row. Simply wrong whenever the cause is a
transfer between flocks on the same page.

**Fix:** `balBirdChain.ts`'s `flag_previous` case no longer builds that
sentence or touches any other row — it now just reports
`unexplainedDelta` (today's reading minus what the chain alone predicts).
A new pure module, `birdTransfer.ts` (`detectBirdTransfers`), pairs
opposite-signed, roughly-equal (within 5%) deltas across every flock on
the same page into one shared message: `"Likely bird transfer X -> Y
(~N birds). Confirm and no correction needed."` An unpaired delta gets
`"bird count changed by N, no matching transfer found, please check"`
instead — honest, never blaming a specific row. Wired in as a new
pipeline STAGE 5 (`applyBirdTransferDetection`, `pipeline.ts`), pushing a
flag reason onto TODAY's row only; neither `bird_population` nor any
other row is ever touched. The dead `PreviousDayFlag` mechanism (type,
field, cross-day `UPDATE` in `upload/actions.ts`) was removed entirely,
along with the now-unused `previousEggs`/`previousWrittenHd` fields it
alone needed.

### 2. The chain could cascade a stale value over a better-matching reading

**The report, confirmed against the database:** BAB-2, 2026-08-05 was
wrong in the database (15551, a since-fixed note/value divergence from
PR #8) when 2026-08-06 was uploaded. The chain computed `15551 − 6 =
15545` and overwrote the correctly-extracted 15566 with it, because 15545
(73.72%) happened to pass the old rule's ONLY bar — "does the candidate
corroborate written HD at all?" — even though the actually-extracted
15566 (73.62%) matched written HD (73.6%) far better. Manually repaired
by the owner on 2026-10-12; this fix addresses the root cause.

**Fix:** `balBirdChain.ts`'s candidate-1 (`auto_correct`) branch now
computes BOTH the chain-candidate's and the actually-extracted value's
gap to written HD, and only auto-corrects when the candidate matches AT
LEAST as well as the extracted figure. Verified directly against the real
numbers: the chain's candidate (15545, gap 0.12) no longer beats the
extracted reading (15566, gap 0.02) — `checkBalBirdChain` now returns
`flag_previous` (today's own reading stands, and — per item 1 above —
is itself a transfer/solo candidate, never a reason to touch yesterday's
row) instead of silently overwriting it.

The second half of this item — re-running the chain on the NEXT day's row
whenever mortality/eggs_total/bird_population changes after the fact (a
human edit on the entry screen, or any pipeline correction) — is **not
yet implemented**. Said plainly: this would need a new, deliberately
separate check (distinct from the real-time upload pipeline, since it
fires on an EXISTING row's edit, not a new extraction) that reads the
next calendar day's saved row, re-derives whether the chain still holds,
and flags that next-day row if not, without ever auto-editing it. Scoped
out of this PR to keep review size manageable; happy to do it as an
immediate follow-up if wanted — flagging this honestly rather than
claiming it's covered.

### 3. Written-vs-calculated HD tolerance was too loose

**The report, confirmed against the database:** three rows saved as fully
clean with a 0.44-0.49pt written/calculated gap — BAB-10 2026-08-07
(written 65.10, calculated 65.54), BAB-1 2026-08-06 (69.40 vs 68.96),
BAB-8 2026-08-05 (70.50 vs 70.01) — while the farm's other rows sit within
about 0.1. Root cause: `writtenHdCheck.ts`'s own 3.0pt engagement
threshold and `fn_validate_daily_production`'s separate 0.2/1.0pt bands
left a 0.3-3.0pt gap reaching NEITHER check.

**Fix:** one named constant, `WRITTEN_HD_CLEAN_TOLERANCE = 0.3`
(`writtenHdCheck.ts`), is now the single boundary between "ordinary
rounding" and "run the digit-evidence search." The acceptance band for
auto-correcting a candidate was tightened from 1.0 to
`WRITTEN_HD_AUTO_CORRECT_MAX_GAP = 0.1` ("if one candidate fix matches
within 0.1, auto-correct"). A gap that clears 0.3 but has no candidate
within 0.1 is now a real flag (`pipeline.ts`'s `applyWrittenHdCheck`,
which previously dropped the "ambiguous" case silently) with the exact
required wording: `"Written HD X differs from calculated Y by Z. Check
eggs, bird count and written HD."` Migration 0019 updates
`fn_validate_daily_production`'s Rule 1 to stop applying its own,
independent flag threshold above 0.3 — that decision now belongs entirely
to the TS pipeline, which has already run by the time this function sees
the row. Ran all three real rows through the actual code
(`scripts/regression-round2-accuracy-fixes.ts`): all three now come back
`ambiguous` with the exact required message, none auto-corrected (their
closest digit-substitution candidates are 0.16-0.84 points away —
nowhere near 0.1).

**A known, deliberate side effect, surfaced rather than hidden:** the
tightened 0.1 band also affects BAB-4's own already-confirmed real
misread (2026-08-01: written 88.1, true value 83.1). The candidate 83.1's
gap to the calculated HD (82.996%) is 0.104 — a hair outside the new 0.1
bar — so this row now comes back `ambiguous` (flagged for a human to
confirm) instead of silently auto-correcting, as it used to.
`scripts/regression-bab4-hd-digit.ts` was updated to assert this new,
intentional behavior rather than papering over it. This is a direct,
foreseeable consequence of the owner's own explicit "within 0.1"
instruction, not a bug introduced by this change — called out here in
case 0.1 turns out tighter than wanted once it's seen affecting a
previously-silent, already-confirmed-correct row.

**Not retroactive:** the three originally-reported rows remain saved
clean in production (re-verified directly: `fn_validate_daily_production`
still returns no reasons/note for them post-migration, since it only runs
on a fresh save, never automatically against existing rows). Re-saving
any of them (even untouched) through the entry screen would now flag them
correctly.

### 4. A "keep original" save left auto_correction_note contradicting the saved value

**The report, confirmed against the database:** BAB-2, 2026-08-07 (id
243) — `auto_correction_note` says `"15557 corrected to 15536"`, but
`bird_population` AND `bird_population_original` were both saved as
15557.

**The exact path, traced, not guessed:** `app/production/actions.ts`'s
`saveProduction` — the manual entry-screen save every "fix this flagged
row" flow goes through. Its `INSERT ... ON CONFLICT DO UPDATE` never
referenced `mortality_original` / `eggs_total_original` /
`bird_population_original` / `hd_percent_written_original` /
`auto_correction_note` at all — only the plain field columns. So when the
owner edited `bird_population` back to 15557 (the pre-correction value)
and saved, the UPDATE changed `bird_population` but left
`bird_population_original` (15557, from the earlier chain correction) and
`auto_correction_note` (still describing "15557 corrected to 15536")
completely untouched — producing exactly the contradiction reported.

**Fix:** `saveProduction` now fetches the row's previously-saved values
first, and for each of the four auto-correctable fields calls a new
`reconcileManualEdit` (`pipeline.ts`): if the NEW value differs from
whatever was saved before, the field's `*_original` is cleared to null
and its sentence is stripped out of the note (`stripNoteSentence`,
matching the same `"<original> corrected to <current>"` marker
convention `assertAutoCorrectionNotesConsistent` already uses) — a manual
save is the owner asserting ground truth directly, so stale provenance
from an earlier auto-correction must never survive to contradict it.
`assertAutoCorrectionNotesConsistent` (narrowed from taking a full
`ResolvedFlock` to a smaller structural interface so this path can call
the exact same check) now runs as a backstop here too, immediately before
every manual save. Verified with the real numbers from id 243, including
the reconstructed OLD-bug case (proving the backstop would have caught
it had it been wired in here before) and a control for saving an
unrelated THIRD value, not just a revert to the original.

**Not touched, per the owner's explicit instruction:** id 243's existing
bad data (note still says "corrected to 15536", values still 15557/15557)
was left exactly as-is in production.

### 5. Noise: duplicate notes, and guard-only rescues

**Duplicate notes — confirmed, fixed.** BAB-10 and BAB-7, 2026-08-06
(ids 241/238): the exact same collision-guard sentence appeared twice in
one row's `auto_correction_note`. Root cause: a two-line Bal Bird block
where BOTH lines were (mis)read as the same suspect value (the row's own
`eggs_total`) pushes one collision note PER discarded reading in
`resolveFieldsLocally`'s bal-bird-disagreement guard — two identical
readings, two identical sentences. Fixed with a new `dedupeNotes`
(`pipeline.ts`, exact-string dedup, order-preserving), applied at the
source (`resolveFieldsLocally`'s `collisionNotes`) and again, defensively,
at the final `auto_correction_note` join point in `upload/actions.ts`.

**Guard-only rescue miscounted as "auto-corrected" — checked, found
ALREADY correct.** Traced every place "auto-corrected" is decided:
`UploadOutcome.autoCorrections` (the "Auto-corrected N values" banner)
and the `flagged`/`"saved clean"` status shown per row are both gated
strictly on a field's `*_original` being non-null — a guard-only rescue
(discarding a bad EXTRA reading) never sets any `*_original`, so it was
never counted. No code change was needed for this half; a regression
fixture (`item5b` in `scripts/regression-round2-accuracy-fixes.ts`) now
pins this down explicitly by running the actual gating condition against
a reconstructed guard-only row, so a future change can't regress it
silently.

**Scope discipline:** touched `balBirdChain.ts` (items 1 & 2),
`birdTransfer.ts` (new, item 1), `writtenHdCheck.ts` (item 3),
`pipeline.ts` (new stage 5, renumbered stages 6-7, `reconcileManualEdit`,
`dedupeNotes`, narrowed `assertAutoCorrectionNotesConsistent`),
`reextract.ts` (`impliedFields`'s new "Written HD" branch),
`app/upload/actions.ts` (wired stage 5, removed the dead
`PreviousDayFlag` path, deduped the final note join),
`app/production/actions.ts` (item 4's actual fix), migration 0019, and
the new/updated regression fixtures. No change to the extraction prompt,
per the owner's explicit instruction. Did not touch any existing bad
production row (ids 193, 237, 243) — left for the owner's own decision.

## Phase 3 increment 14: extend extraction to the egg stock ledger and feed bag box (2026-10-19)

The owner's full worked spec (two parallel egg ledgers, two feed bag boxes,
five checks each, single-digit-repair-or-flag resolution) implemented as a
genuinely SEPARATE step, after Daily Production's prompt/few-shot
examples/stages 1-7 — none of which were touched. Schema plan was shown
and two open points confirmed with the owner before any migration ran: (1)
keep `daily_egg_stock_entries.amount_eggs` SIGNED, matching the existing
convention; (2) rework `/egg-stock`'s manual entry screen to be
two-section-aware now, not later.

### Schema (migration 0020, applied and verified live)

- `daily_egg_stock_summary`: `+ section` (`'small'`/`'big'`, NOT NULL,
  unique key becomes `(farm_code, date, section)` via a partial index —
  there was previously no way to hold the farm's two parallel ledgers for
  one day at all), `+ opening_balance_eggs` and `+ total_line_eggs` (the
  register's own OB and written-total figures, both previously
  untracked — `total_eggs_produced` stays the day's PRODUCTION figure,
  never the total), one `*_original` column per auto-correctable field,
  `+ auto_correction_note`, `+ deleted_at`. `grade_*` columns untouched,
  per the owner's explicit instruction.
- `daily_egg_stock_entries`: `+ amount_eggs_original`,
  `+ auto_correction_note`. Deliberately no own `deleted_at` — an entry's
  lifecycle is tied to its parent summary row (always read via a join to
  a non-deleted summary), not an oversight.
- `egg_stock_entry_category` enum: `+ 'local_sale'`, `+ 'labour_take'`.
- `daily_feed_bag_stock`: `+ deleted_at`, one `*_original` column per one
  of its seven raw fields (more columns than Daily Production's four, but
  the SAME one-column-per-field convention, kept consistent rather than
  inventing a second pattern for this one table), `+ auto_correction_note`.
  Its existing `UNIQUE(farm_code, flock_group, date)` becomes a partial
  index `WHERE deleted_at IS NULL`.
- New table `ledger_extraction_issues`, an exact mirror of
  `daily_production_page_issues` — a failed/timed-out ledger/feed read is
  recorded here, never conflated with an actual Daily Production issue.
- New table `daily_egg_stock_summary_flocks`, an exact mirror of the
  EXISTING `daily_feed_bag_stock_flocks` (migration 0008) — section
  membership is captured explicitly per upload, never guessed from a
  BAB-number range (which shifts under renumbering), and Daily Production
  itself gets no new column at all, keeping its own behavior unchanged.
- `fn_validate_egg_stock_summary` and `fn_validate_feed_bag_stock`
  rewritten/extended for the real 5-point checklists — this is the SINGLE
  source of `flagged`/`flag_reason` for both the manual entry screens and
  the new auto-extraction path (the TS-side resolve functions only ever
  try to FIX a value before writing; whether the result is flagged, and
  with what wording, is decided here, the same split
  `fn_validate_daily_production` already has with `pipeline.ts`).
  `fn_recompute_egg_stock_running_balances` now starts from the written
  total line (falling back to opening+production, then production alone)
  instead of production alone, since opening didn't exist as a concept
  before.

**Verified live against production Supabase**, not just by inspection:
reproduced the owner's own Aug 2 big-ledger arithmetic (closing 185,550 —
the owner explicitly hadn't read this off the photo and asked for it to be
checked; confirmed by hand AND by running the real validation function),
confirmed a deliberately wrong closing (185,540) correctly flags with all
three expected reasons, and confirmed the check-5 previous-day message
("opening_balance_eggs 185520 does not match the previous day's closing
balance 185550 for the big ledger") fires exactly as specified.

### Extraction

`lib/extraction/ledgerFeedExtraction.ts`: a second, separate Anthropic
call (`extractLedgerAndFeed`), reading ONLY the egg ledger(s) and feed
box(es) on the same already-uploaded photo — raw numbers and per-field
confidence only, including a category GUESS per deduction line (reading/
classifying a label is not arithmetic, so this is consistent with how
`daily_egg_stock_entries.category` was already described as "AI-
classified" before this PR — but closing balances, totals, and any
repair are always decided in code, never asked of the model). No
few-shot examples added, per the owner's "only if needed after testing" —
there was no way to test against a real photo this session (no live
`ANTHROPIC_API_KEY`), stated plainly rather than guessed at.

### Resolution (pure, no database)

- `lib/extraction/digitRepair.ts` (`findSingleDigitRepair`): the generic
  "exactly one single-digit change to one named field repairs every
  currently-failing check" search, shared by both the egg ledger and the
  feed box — reuses `digitEvidence.ts`'s existing confusion pairs. The
  search space is restricted to the caller's own fields ONLY, which is
  what structurally enforces "never change Daily Production from here,
  never touch the previous day's row" — those are passed in only as fixed
  comparison targets inside a check closure, never as candidate fields.
- `lib/extraction/eggLedgerResolve.ts` / `feedBoxResolve.ts`: the five
  checks each, built on top of `findSingleDigitRepair`. Sign convention
  note: `eggLedgerResolve.ts` works entirely in the register's own
  POSITIVE terms (a deduction's magnitude, never its signed DB value) —
  `digitSubstitutionCandidates` only ever returns positive candidates, so
  this is also what makes the repair search correct for deductions, not
  just a readability choice. The existing signed-storage convention is
  applied only at the write boundary (`writeLedgerFeed.ts`), per the
  owner's own confirmed answer to keep it.
- `lib/extraction/writeLedgerFeed.ts` / `ledgerFeedPipeline.ts`: the
  persistence + orchestration layer, parallel to `writeDailyProduction.ts`.
  Which flocks belong to the "big"/"small" ledger (and matching feed
  group) is taken directly from the SAME per-upload section tagging
  (`main`/`continuation`) the Daily Production extraction already did
  for THIS upload — reusing in-memory data from the same request, rather
  than adding a persisted column to `daily_production` or guessing from a
  label range.

### Wiring (never blocks or changes Daily Production)

`app/upload/actions.ts`: the ledger/feed step is a separate
`try`/`catch` placed AFTER the Daily Production transaction's own
`try`/`catch` has already returned (on success OR failure). Any failure —
the vision call itself, a timeout (a 90s per-request timeout is set
explicitly, rather than relying on the SDK's much longer default), a
write — is caught there alone and recorded as a `ledger_extraction_issues`
row ("ledger not read, re-run"); it is never rethrown, and nothing about
it can affect the Daily Production result already decided and returned
on error above this point.

**What's verified vs. not, stated plainly:** the resolve-level logic (all
five checks, single-digit repair, ambiguous-stays-flagged) is verified
directly in `scripts/regression-egg-ledger-feed-box.ts` against the
owner's own real numbers. The "a ledger/feed failure never blocks Daily
Production" guarantee is verified by the actual CODE STRUCTURE (read
`app/upload/actions.ts`) plus one concrete, reproducible failure in this
sandbox (`extractLedgerAndFeed` throwing because no `ANTHROPIC_API_KEY`
is configured here — exactly the failure mode this guarantee exists for)
— not by a full live end-to-end upload, since this session has no live
database connection or Anthropic API key to run one. The model's own real
extraction behavior against an actual photo is similarly unverified this
session.

### Display

`/egg-stock` reworked to two fixed section cards (small/big), mirroring
`/feed-bag-stock`'s existing multi-group-card pattern — kept intentionally
minimal/functional only, per the owner's explicit answer, no layout
changes beyond what two-section-awareness requires. `/flagged` gets a new
"Ledger/feed box not read" banner (mirroring the existing page-issues
banner) and now also lists flagged `daily_feed_bag_stock` rows (it
already listed `daily_egg_stock_summary` rows before this PR, just without
a `deleted_at` filter, now added). The upload result page shows ledger/feed
auto-corrections and flags the same way Daily Production's already are.

### Also in this PR: the deferred next-day chain re-check

From the prior "Round 2 accuracy fixes" PR, item 2's second half: when a
PAST row's mortality/eggs_total/bird_population changes (a human edit on
the entry screen, reached directly or via `/flagged`), the day-to-day
bal-bird chain the NEXT day's already-saved row was checked against may no
longer hold. `lib/extraction/nextDayRecheck.ts`
(`checkNextDayChainStillHolds`) re-runs that exact chain check against the
next day's row using the just-saved value as the new "previous day" input;
`app/production/actions.ts`'s `saveProduction` fetches the next day's row
and applies the result as a flag ONLY — the next day's row is never
auto-edited. A fixed, substring-matched marker
(`NEXT_DAY_CHAIN_FLAG_PREFIX`) lets a re-save replace or clear this
SPECIFIC flag without disturbing any other flag reason already on that
row (`stripNextDayChainFlag`). Verified directly against the real BAB-2
Aug5/Aug6 numbers from the prior PR's own stale-chain-cascade incident:
editing Aug 5 back to the stale, wrong 15551 correctly flags Aug 6;
editing it to the true 15572 clears that flag again.

**Scope discipline:** touched `lib/extraction/digitRepair.ts`,
`eggLedgerResolve.ts`, `feedBoxResolve.ts`, `ledgerFeedExtraction.ts`,
`writeLedgerFeed.ts`, `ledgerFeedPipeline.ts`, `nextDayRecheck.ts` (all
new), `lib/eggstock-types.ts`, `lib/eggstock.ts`, `lib/feedBagStock.ts`,
`lib/records.ts`, `components/EggStockForm.tsx`,
`components/FeedBagStockForm.tsx`, `components/UploadForm.tsx`,
`app/egg-stock/actions.ts`, `app/feed-bag-stock/actions.ts`,
`app/flagged/actions.ts`, `app/flagged/page.tsx`,
`app/production/actions.ts`, `app/upload/actions.ts`, migration 0020, and
the new regression fixture. Zero changes to `lib/extraction/dailyProduction.ts`
(the prompt, few-shot examples, and schema), `lib/extraction/pipeline.ts`'s
stages 1-7, or any Daily Production SQL function beyond what's needed —
confirmed via `git status` and by re-running every existing Daily
Production regression fixture unchanged (all still pass).

## Phase 3 increment 14, follow-up: production crash — `section_subtotals` never got the `flocks` guard (2026-10-12)

Owner report: a fresh upload on the live deploy failed with "Photo was
read, but something went wrong saving the results. Technical detail:
c.filter is not a function or its return value is not iterable" — and,
confirmed directly against Supabase, **nothing** was saved: no
`daily_production` row, no `daily_egg_stock_summary` row, no
`daily_feed_bag_stock` row. The owner's own framing: either the bug is in
the Daily Production path (from increment 13's bird-transfer/stage
reordering work), or the egg-ledger/feed-box step (increment 14) isn't
actually isolated from Daily Production the way it's supposed to be.

**Root cause, confirmed by re-reading the actual code (not guessed):** the
"Photo was read, but something went wrong saving the results" text is a
FIXED string, produced by exactly one `catch` block — the one wrapping the
Daily Production `withTransaction(...)` call in `app/upload/actions.ts`.
That already narrows it to the Daily Production path, not the separate
ledger/feed step (which has its own, differently-worded failure text and
runs in a completely separate `try/catch` AFTER Daily Production has
already committed).

`extraction.section_subtotals` (`lib/extraction/dailyProduction.ts`) comes
from the exact same unchecked `toolUse.input as ExtractionResult` cast as
`extraction.flocks` — and `extraction.flocks` already got an explicit
`Array.isArray` guard after the 2026-09-30 "X is not iterable" incident
(see `extractDailyProductionSafely`). `section_subtotals` never got the
same guard. `app/upload/actions.ts` only ever did
`extraction.section_subtotals ?? []`, which protects against
null/undefined but not against some OTHER non-array value a malformed or
partial model tool-call response could contain for a field the schema
declares as `"type": "array"`. That value was handed straight to
`pipeline.ts`'s `applyMortalityChecksum` (stage 3) and `applyPageChecksum`
(stage 6), both of which call `mortalityChecksum.ts`/`pageChecksum.ts`'s
own `subtotals.filter(looksLikeGenuineSubtotal)` with no defensive check —
a non-array `subtotals` throws `"subtotals.filter is not a function"`
(minified to `"c.filter is not a function"` on Vercel's production
build), **inside** the Daily Production transaction, before a single row
has been written — hence the full rollback and the "nothing was saved at
all" symptom. Confirmed by temporarily reverting the fix and running the
new fixture: the exact error text reproduces at every real call site
(`checkMortalitySectionChecksums`, `checkPageChecksums`, and the
`applyMortalityChecksum`/`applyPageChecksum` wrappers `app/upload/actions.ts`
actually calls).

**This has nothing to do with the egg-ledger/feed-box step.** That step's
own extraction (`ledgerFeedExtraction.ts`) already has an `Array.isArray`
guard on its own two array fields (`egg_ledgers`/`feed_boxes`), throwing a
clean, named `Error` instead of crashing — and it runs in its own
`try/catch`, strictly after Daily Production's transaction has committed,
unable to affect Daily Production's result either way. The owner's two-
sided hypothesis resolves cleanly to one side: the bug was in the Daily
Production pipeline itself, not a leak in the ledger/feed step's
isolation.

**Fix:** `checkPageChecksums` (`pageChecksum.ts`) and
`checkMortalitySectionChecksums` (`mortalityChecksum.ts`) now guard their
`subtotals` parameter with `Array.isArray(subtotals) ? subtotals : []` —
the same defensive pattern already used elsewhere in this codebase (e.g.
`pipeline.ts`'s `resolveFieldsLocally`, for `raw.birdPopulationReadings`).
A malformed `section_subtotals` is now treated exactly like the
already-handled null/undefined case ("no subtotal evidence available"),
never a crash. The same guard was added to `pipeline.ts`'s
`applyBirdTransferDetection`, `dedupeNotes`, and
`excludeAlreadyAutoCorrectedFields` — not the confirmed cause of this
incident (their one real call site in `app/upload/actions.ts` always
passes a genuine array today), but named in the bug report and deserving
the same backstop against the same class of bug. `birdTransfer.ts`,
`balBirdChain.ts`, `nextDayRecheck.ts`, `app/flagged/actions.ts`,
`lib/records.ts`'s `listOpenLedgerExtractionIssues`, and
`components/UploadForm.tsx` were all individually re-read and confirmed
already safe (no unguarded `.filter` on a value that can be non-array at
that call site).

**Stage-naming (owner's item 4):** `app/upload/actions.ts`'s
`logAndFriendly` now takes a `stage` argument, prefixed onto the
`technicalDetail` line as `"failed in: <stage> — <message>"` (e.g.
`"failed in: daily production pipeline — ..."`) for all three of its catch
blocks (photo storage, extraction call, daily production pipeline); the
separate ledger/feed catch block's own `ledgerFeedIssue` text got the same
`"(failed in: ledger/feed pipeline)"` marker. The user-facing `friendly`
text is unchanged — only the technical-detail line a bug report would
quote now names which stage threw, so a future failure doesn't require
re-deriving this same investigation from scratch.

**Isolation, proven, not just asserted (owner's item 3):** this sandbox has
no live DB/API access, so `extractAndSaveLedgerFeed` can't be exercised
end-to-end — what's actually provable, and is proven in
`scripts/regression-ledger-feed-isolation.ts`, is the structural guarantee
`app/upload/actions.ts` is built on: two sequential, independent
`try/catch` blocks, where the second's own catch can only ever set
`ledgerFeedIssue`, never touch `error`/`written`/`autoCorrections` (already
decided by the first block, including this exact TypeError text thrown
from a stand-in for the ledger/feed step).

**Copy fix (owner's item 5):** `app/upload/page.tsx` no longer says "Daily
Production only, for now... Egg Stock Ledger and Feed Bag Stock extraction
are next" — both are read now (since increment 14); the page now says so
and names that a ledger/feed failure is reported separately rather than
blocking the Daily Production save.

**Regression fixtures:** `scripts/regression-malformed-section-subtotals.ts`
(reproduces the exact crash via every real call site before the fix —
confirmed in this session by temporarily reverting the fix — then proves
the fix tolerates it, and that normal well-formed input is unaffected) and
`scripts/regression-ledger-feed-isolation.ts` (proves the two-phase
isolation structurally, including with the exact production error text).
Every pre-existing regression fixture re-run unchanged, all still pass.

**Scope discipline:** touched `lib/extraction/pageChecksum.ts`,
`lib/extraction/mortalityChecksum.ts`, `lib/extraction/pipeline.ts`,
`app/upload/actions.ts`, `app/upload/page.tsx`, and the two new regression
fixtures. No schema/migration change, no change to any extraction prompt,
no change to any stage's actual correction/flagging logic — only defensive
input guards and error-message text.

## Upload page: iPad/iPhone Safari file picker, HEIC, and size limits (2026-10-13)

Owner request: on iPad/iPhone Safari, the photo field must offer Photo
Library and Choose File, not just the camera, and photos picked from the
Photo Library can be HEIC — confirm that's handled end to end.

**1. File picker.** `components/UploadForm.tsx`'s file input had
`capture="environment"`, which forces iOS/iPadOS Safari straight into the
camera and hides Photo Library/Choose File entirely. Removed. `accept`
changed from `"image/*"` to `"image/*,.heic,.heif"` — the explicit
extensions are needed because some browsers don't reliably map `.heic`/
`.heif` to an `image/*` MIME type on their own, which can otherwise hide a
HEIC file from an `image/*`-only accept filter.

**2. HEIC, traced end to end.** Since iOS 13, Safari hands a Photo Library
HEIC pick to the page as the ORIGINAL HEIC file, not an auto-converted
JPEG — so this is a real, common case, not an edge case. Traced the whole
path: `UploadForm.tsx` → `compressImageForUpload` (`lib/compressImage.ts`)
→ `uploadRegisterPhoto` (`lib/storage.ts`, just stores bytes, doesn't care
about format) → `app/upload/actions.ts`'s `photoMediaType = file.type ||
"image/jpeg"` → `extractDailyProduction` (`lib/extraction/dailyProduction.ts`)
→ the Anthropic API call, which only accepts `image/jpeg`, `image/png`,
`image/gif`, `image/webp`. A raw HEIC file reaching that last step fails
the API call outright — caught by the existing "extraction call failed"
catch, but surfaced as a generic "something went wrong reading this
photo" with no hint that the actual problem is the file format, not photo
quality, and that retrying the same photo can never work.

Found a second, specific bug in `compressImageForUpload` itself:
`if (!blob || blob.size >= file.size) return file;` discarded the
converted JPEG and kept the ORIGINAL file whenever the re-encode wasn't
smaller — which HEIC commonly triggers, since HEIC generally compresses
better than an equivalent-quality JPEG. So even on a browser that CAN
decode HEIC (confirmed: Safari can, via the OS's native image decoder;
Chromium/Android generally cannot, having no built-in HEIC codec), the
function could still silently hand back the original, unusable HEIC file
instead of the JPEG it had just successfully produced.

Fixed both failure modes in `compressImageForUpload`:
- A file whose declared type isn't one of the four API-accepted types
  (`ANTHROPIC_SUPPORTED_TYPES`) is now ALWAYS converted to JPEG when
  decode succeeds, regardless of the size comparison — there is no
  "smaller but still unusable" option for it.
- If decode genuinely fails for such a file (the browser can't read HEIC
  at all), it now throws a new `UnsupportedPhotoFormatError` with a clear,
  actionable message (names HEIC specifically when the type/extension
  looks like HEIC, points at the iPhone's Camera → Formats → "Most
  Compatible" setting) instead of silently handing back a file that can
  only ever fail later. `UploadForm.tsx`'s `handleFileChange` catches it
  and shows the message via the existing `clientError` banner, clearing
  the input — the same UX pattern already used for "photo too large."
- For a file already in an API-safe format, every existing behavior is
  byte-for-byte unchanged: same size-comparison fallback, same silent
  "keep original on any other decode failure" path.

**3. Size vs. the server's body limit.** `next.config.ts`'s
`serverActions.bodySizeLimit` is `8mb`; `UploadForm.tsx`'s own
pre-submit `MAX_UPLOAD_BYTES` check is `7mb`. `compressImageForUpload`'s
defaults (`maxDimension: 2000`, `quality: 0.9`) already downscale any
larger photo to at most 2000px on the long edge before upload — below the
owner's suggested ~2500px legibility floor, but that 2000px figure was
itself a deliberate choice from the 2026-09-28 digit-accuracy pass (bumped
up from 1600px specifically because smaller was hurting digit legibility),
so it already clears the bar this request is checking for; left
unchanged, per "don't change anything else." Verified empirically (real
Chromium, not just by inspection): a deliberately large, visually busy
4000×3000 synthetic photo compresses to ~220KB after the existing
pipeline — far under both limits, with comfortable headroom even for a
much busier real register photo.

**Testing — what WAS verified, concretely, in this session:**
- A temporary, not-committed Playwright + headless Chromium harness
  (this sandbox has Chromium pre-installed but no WebKit/Safari) ran the
  ACTUAL `lib/compressImage.ts` code (compiled, not reimplemented) against:
  a large ordinary JPEG (unchanged behavior: resized, smaller, still
  comfortably under both size limits); a small file labeled
  `image/heic` whose bytes decode successfully (standing in for "a
  browser that CAN decode real HEIC," i.e. Safari) — confirmed it is
  ALWAYS converted to JPEG now, even though the converted copy is BIGGER
  than the tiny original, which is exactly the bug being fixed; a
  genuinely undecodable `image/heic`-labeled file (standing in for a
  browser with no HEIC codec at all, e.g. Chromium/Android) — confirmed it
  throws `UnsupportedPhotoFormatError` with a message naming HEIC and the
  Settings fix, rather than silently returning garbage; and a corrupt but
  already-`image/jpeg`-typed file — confirmed the old silent-fallback
  behavior is completely unchanged for formats the API already accepts.
- The actual rendered `/upload` page (real Next.js dev server, real
  Chromium) was driven end to end: confirmed the file input's live DOM
  attributes (`accept="image/*,.heic,.heif"`, no `capture`); confirmed
  selecting an ordinary photo shows no error and the submit button
  re-enables; confirmed selecting an undecodable HEIC-labeled file shows
  the HEIC-specific error banner, clears the broken file from the input,
  and leaves the submit button usable — with zero uncaught page errors
  either way.

**What could NOT be tested (plainly, per the owner's own request):** real
Safari/WebKit — this sandbox has no WebKit browser at all, only Chromium,
so the actual behavior of real iOS/iPadOS Safari's file picker UI (does
Photo Library/Take Photo/Choose File actually all appear with this
`accept` value, on real hardware, on a real current iOS version) and real
Safari's native HEIC decode path (via `createImageBitmap` on an actual
HEIC-encoded file, not a relabeled JPEG standing in for one) were never
exercised on the real target browser/OS — only reasoned about from known
WebKit/iOS behavior and verified structurally in Chromium. The owner's own
verification on a real iPhone/iPad is the only way to close that gap.

**Scope discipline:** touched exactly `components/UploadForm.tsx` and
`lib/compressImage.ts`. No layout change, no extraction-logic change, no
change to `next.config.ts`'s body size limit or to any other file; full
diff is two files. All pre-existing regression fixtures re-run unchanged,
all still pass.

## V4 build prompt, slice 1: bird movements — resolution logic + review UI (2026-10-15)

Owner handed a large, multi-phase "V4 build prompt" (Phase 1: reader rebuild,
multi-photo queue, review screen; Phase 2: egg rates + costs; Phase 3: flock
generations + chick batches + moulting; Phase 4: dashboard/alerts) — far too
large for one PR. Working through it phase by phase, PR by PR, starting with
the piece of Phase 1 that was most self-contained and fully verifiable in
this sandbox (no ANTHROPIC_API_KEY/DATABASE_URL here — see below for how
verification was actually done).

**What was found before writing anything:** `flock_movements`,
`chick_daily_mortality`, `daily_egg_rates`, and 3 extra `bv300_standard_laying`
columns were already applied directly against the live Supabase project
(migrations dated 2026-10-15, presumably the owner's own prep ahead of this
prompt), with real seeded historical data (28 movement rows, 48 chick-mortality
rows, 31 egg-rate rows) — but zero app code touched any of them, and none of
it had a matching file in `db/migrations/`. Backfilled `db/migrations/0021-0023`
+ `db/seeds/0004` to restore repo/DB parity (schema only — the real historical
rows are operational data, same treatment `daily_production`'s rows already
get: never checked into the repo, live in the database only).

Also found, incidentally, a SEPARATE pre-existing gap while reconciling this:
`db/seeds/0003_bv300_standards.sql`'s `bv300_standard_laying` seed only has
~19 sparse-week rows, but the live table has a full 82-row (every week 19-100)
table. This predates this PR and isn't fixed here — noted under "for later"
below.

**This PR builds the structural piece only** — `lib/flockMovements.ts` (list
open items, 5 resolution functions) + a new "Bird movements needing review"
section on `/flagged` + server actions in `app/flagged/actions.ts`. Reading
margin notes off the photo itself (feeding this same table) is a separate,
harder, later slice — this PR works with whatever's already in
`flock_movements`, regardless of how it got there.

Five one-tap resolutions, matching the ground rules' exact wording
("another flock, Anil farm, sold with price per bird, culled") plus a 5th the
schema and the already-seeded real data already use and this prompt's wording
didn't name (`count_adjustment` — the owner confirming the written figure
itself is correct, nothing moved; e.g. BAB-2 2026-08-22, -5, already in the
database before this PR). Sale and cull are guarded to outflows only
(`birds_change < 0`) at the SQL level, not just hidden in the UI. Anil farm is
free text in `buyer` (not a `flocks` row — confirmed the real seeded data
already does this, and that `farms` does have a separate `APF` row for it,
unrelated to this table), matching the real data's own established
convention exactly, verified against it directly. Every resolution only ever
updates the ONE row being resolved — never a guessed-at counterpart row on
another flock/date — per the ground rule against silently assuming things.

**Verification — unusually thorough for this sandbox, because it was
possible:**
- Every one of the 5 UPDATE statements was run, via Supabase MCP, directly
  against the REAL live Supabase project's 3 real currently-unresolved rows
  (BAB-2 -275 2026-08-16, BAB-4 +800 2026-08-17, BAB-2 -5 2026-08-22, found by
  querying `needs_review=true AND reviewed_by_owner=false` directly), wrapped
  in `BEGIN; ... ROLLBACK;` — confirmed each produces exactly the right field
  values against the real schema and real data, then rolled back so the
  owner's actual queue is untouched by this verification.
- Discovered PostgreSQL 16 is installed in this sandbox (not previously
  known) — set up a real local Postgres, ran the full `db/migrations/0001-0023`
  + `db/seeds/0001-0004` against it from scratch (confirming the new
  migration files apply cleanly in sequence with the full history), inserted
  representative flock/movement rows mirroring the real ones, and ran the
  ACTUAL Next.js dev server against this real database — true end-to-end
  verification, not just pure-function fixtures. Used headless Chromium
  (Playwright) to really click through the review screen: confirmed Sold/
  Culled buttons don't even render for an inflow row (BAB-4 +800); submitted
  "Another flock," "Anil farm," "Count is correct," and "Sold" (with a price)
  through real `<form>` submits, and confirmed via direct `psql` against that
  same local database that each produced exactly the intended row — correct
  `movement_type`, `counterpart_flock_id`/`buyer`/`price_per_bird`, `reason`,
  `needs_review=false`, `reviewed_by_owner=true` — and that the card
  disappeared from the queue once resolved.
- `npx tsc --noEmit`, `npm run lint`, `npm run build` all clean; all 6
  pre-existing regression fixtures re-run unchanged, still pass.

**Scope discipline:** touched `lib/flockMovements.ts` (new),
`app/flagged/actions.ts`, `app/flagged/page.tsx`, plus the 4 migration/seed
backfill files. No change to the Daily Production pipeline, no change to any
extraction prompt/schema (margin-note reading is explicitly a separate PR),
no RLS/auth change (per the ground rules — tables confirmed still
RLS-disabled via `get_advisors`, same as every other table, untouched).

## V4 build prompt, facts update (2026-10-16): purchased option + feed-box biweekly recording

Owner's follow-up message confirmed several real cases and added one
one-tap resolution ("purchased") the first bird-movements PR didn't have.
Two concrete, verified gaps found and fixed — neither touches the reader,
so both shipped straight to `main` (per the owner's own rule: smaller
pieces that don't touch the reader can merge as they're ready).

**1. "Purchased" resolution** (`lib/flockMovements.ts`,
`resolveFlockMovementAsPurchased`) — an inflow a flock's own chain can't
explain, that isn't from another flock and isn't from Anil farm: birds
bought from outside. Guarded to `birds_change > 0` (the mirror of the
sale/cull guard), reuses the `buyer` field (already established for Anil
farm) rather than a new column — no schema change, per the owner's rule 7.
Also: when a movement's own `register_note` already names a specific flock
(e.g. BAB-4's real still-open row, 2026-08-17, +800: "...possibly the 1080
that left BAB-7 on Aug 11"), the "Another flock" dropdown now defaults to
that flock instead of a bare placeholder — still just a suggestion, never
auto-applied, the owner can change it before submitting.

**2. `fn_validate_feed_bag_stock`'s Check 5 was flagging a confirmed,
ongoing supervisor habit.** Queried the real `daily_feed_bag_stock` rows
directly: 2026-08-06 and 2026-08-09 already carry a hand-written
`flag_reason` explaining the supervisor's every-two-days recording (with
`flagged = false`) — but that text was a one-time historical annotation,
not something the live `fn_validate_feed_bag_stock` function actually
knows; re-running it against those same rows (confirmed directly) would
still re-flag them, since Check 5 (OB must equal the previous day's
closing) has no exception for this. Migration 0024 suppresses Check 5
entirely for dates before 2026-11-01 (when the owner says the habit
stops); Check 1 (OB + produced = total) is untouched — it stays a general,
valuable check, since the one CONFIRMED case of a real arithmetic error
(2026-08-11, 143+132≠264) is a one-off historical fact, not a recurring
pattern, so it's handled the same way every other confirmed-real,
non-error flag in this app is handled: that specific row was marked
`reviewed_by_owner = true` directly (matching exactly what clicking "Mark
reviewed" in `/flagged` would have done), not exempted from the check
going forward.

Verified directly against the real live Supabase project (not a copy):
ran `fn_validate_feed_bag_stock` on the real Aug 1 (clean), Aug 6 and Aug 9
("every two days") and Aug 11 (confirmed arithmetic error) rows after
applying the migration — confirmed Aug 6/9 now return no reasons, Aug 11
still correctly returns the Check-1 mismatch (proving the fix is scoped to
Check 5 only), and Aug 1 is unaffected. Also verified "Purchased" and the
BAB-7 suggestion end to end: real local Postgres, real Next.js dev server,
real headless-Chromium form submission, confirmed via `psql` that the
write landed exactly as intended and the card left the queue.

**Branching note:** this PR's commit is based on `main`, not on the
shared feature branch — the feature branch's tip at this point also
carries the margin-note extraction commit (reader-touching, held back per
the owner's instruction), and a PR from that branch would have pulled it
in too. A separate branch off `main` was the only way to merge this piece
without the reader commit riding along; the feature branch keeps
accumulating reader work in the meantime.

## V4 build prompt, owner update (2026-10-16): BAB-7 suggestion was wrong on its only real test

The owner confirmed, directly in the database already (nothing for this
session to write): BAB-4's real +800 row (2026-08-17) was shifted FROM
Anil farm TO Yash farm — `reviewed_by_owner = true`, `buyer = 'Anil
farm'`, reason already recorded. BAB-5's -713 row (2026-08-09) was
likewise already resolved as an Anil-farm shift. Both independently
re-verified read-only against the live Supabase project before touching
anything — confirmed already correct, nothing to redo.

This means the "default the dropdown to whatever flock the register_note
mentions" heuristic added in the previous PR (regex-matching "BAB-\d+" in
the note text) was WRONG on the one real row it ever had to guess about —
the note said "possibly ... BAB-7", but the real answer was Anil farm, not
BAB-7. Removed the heuristic entirely (`app/flagged/page.tsx`) — the
dropdown goes back to a plain, unselected placeholder. The "Purchased" and
"Anil farm" one-tap buttons themselves are untouched and stay available
for future rows; only the speculative default-selection guess is gone.

Also independently re-confirmed, read-only, directly against the live
database (not assumed from the previous PR's own claim):
- `fn_validate_feed_bag_stock` (migration 0024) is genuinely live and still
  behaving correctly — re-ran it against the real Aug 6/9/11 rows again,
  identical results to the first verification.
- The three egg-ledger breakage amounts the owner named (Aug 24 -300, Aug
  26 -180, Aug 30 -210) are already `category = 'breakage'` in the live
  `daily_egg_stock_entries` table, and the Aug 26/30 ones are already
  `reviewed_by_owner = true` — nothing to change there either.

**Deliberately NOT touched, per explicit instruction:** BAB-2's two real
still-open movement rows (2026-08-16, -275, sold/price unknown; 2026-08-22,
-5, counting difference) — the owner is using these to test the review
screen themselves and asked that they stay unresolved. No resolve function
was called against either row this round; both were only ever read via
plain `SELECT`s.

## Noted for later phases (no Phase 1 action)

- **`bv300_standard_laying` seed/live mismatch** (found 2026-10-15, not fixed
  in this PR): `db/seeds/0003_bv300_standards.sql` only seeds ~19 sparse-week
  rows, but the live table has a full week-by-week 82-row table (weeks 19-100).
  A fresh database built from this repo's migrations+seeds alone will be
  missing most of those rows and most of migration 0022/seed 0004's new
  columns won't attach to anything. Needs its own reconciliation pass (dump
  the live table's original 5 columns too, not just the 3 new ones this PR
  already dumped) before Phase 4's dashboard leans on it at finer granularity
  than the sparse table provides.

- **Trays-vs-eggs magnitude heuristic (owner addendum, 2026-07-09):** register
  numbers can be trays or eggs depending on magnitude (1 tray = 30 eggs;
  tray-scale ≈ up to a few thousand, egg-scale = tens of thousands). Phase 3
  must treat a magnitude that doesn't fit the expected unit scale for a column
  as a flag trigger — never a silent auto-conversion. Full wording in the
  addendum at the end of `docs/source-specs/extraction-logic.txt`.

- **Phase 3 contradiction to reconcile:** the extraction spec says ledger sale lines
  "attempt match to sales table by name" and lists a "no confident sale match" flag — but
  both docs elsewhere state `sales` is *generated from* ledger entries and has no
  independent source, so there is never anything pre-existing to match against.
- **Potassium Chloride dosage units** — flagged in the brief as unverified against the
  register's actual units; re-check when real Feed Stock pages are entered in Phase 2.
- **Egg Stock Ledger variable-line structure** — to be validated against a full week of
  real entries during Phase 2, per the brief.

## Analytics board + by-day flag review (2026-10-21)

Built from the data already in Supabase; no Anthropic calls, no schema change,
no RLS change, reader code untouched, `READER_V2_ENABLED` not set.
`claude/v4-master-prompt.md` and `claude/v4-analytics-decisions.md` were not
reachable from this session (not in the repo or any branch), so the rules
below come from the owner's task message; anything those docs would add or
change is NOT reflected here.

- **Engine** (`web/lib/analytics/engine.ts`) is pure functions over plain rows,
  so the same code runs in the page and in `web/scripts/analytics-check.mts`
  against exported copies of the real rows (17 negative self-tests included).
- **Identity:** flocks are joined by `flock_internal_id` only. The register
  label (`display_label_as_written`) is shown as "the label that day", with a
  "placed Mon YYYY" tag so BAB-5 in August (d6b2…) and BAB-5 in September
  (0d0b…) are never confused. CORRECTION (V5, 2026-10-23): `flocks.display_label`
  is NOT stale — it is the real flock name (the owner confirmed DB flocks BAB-3, 4, 5,
  6, 7, 10, 9, 8 are what the register's BAB-1…8 mean from 9 Sep). The screens now show
  it first and the register label as secondary text.
- **Moulting is inferred, not recorded** (no table/column holds it): feed ≤ 25%
  of the flock's own prior 7-day average, and HD still under 80% of its
  pre-withdrawal HD. On the real data this marks only BAB-5's August flock,
  17 Aug → 26 Sep. One function (`moultOn`) to swap when moults are recorded.
- **Choices the brief left open** (all constants in `RULES`): card colour is
  the 7-day HD as a share of the BV300 standard for the flock's age (green ≥
  90%, amber 80–90%, red < 80%); "mortality creeping" = last 7 days ≥ 1.5× the
  14 before and ≥ +1 death/day; "trending below" = HD fell ≥ 2 points week on
  week and is > 3 under standard; egg stock days = closing eggs (all ledger
  sections) ÷ 7-day average eggs laid; feed days = closing bags ÷ 7-day average
  box consumption.
- **Reviewing:** "Reviewed" on an alert and "Right as read" on /flagged both set
  the existing `reviewed_by_owner` on the record (production row, feed box,
  egg-ledger summary or line). The one derived check (an egg-ledger opening
  that differs from the previous day's closing) is not stored as a flag; it is
  computed when the screen loads and answered through the summary row's
  `reviewed_by_owner`.

## V7 — week / month / year views (owner decisions)
- **Week = Monday to Sunday.** Month = calendar month, year = calendar year. A
  month's first and last week are clipped to the month. A period still running
  says "so far, N days".
- **HD% for a period is pooled**: total eggs ÷ total bird-days × 100, never the
  mean of daily percentages (a day with fewer birds must not weigh the same as
  a day with more). The mean is shown only in "More numbers" to show the two differ.
- **A cost that was not entered is MISSING, not zero.** Cost totals are labelled
  "so far", profit "incomplete", and the missing inputs are listed with a link
  to enter them. Profit is always an estimate.
- **Partial periods are never mixed with full ones silently.** Every period
  says "N of M days have data"; averages and comparisons use per-day rates over
  days with data only.
- **Comparison** is with the previous period of the same kind and, when data
  exists, the same period last year (until then: "no earlier data"). Arrows are
  coloured good/bad per measure (more deaths = bad, more eggs = good) and also
  say "better"/"worse" in words.
- **Bird sales and Anil-farm transfers are movements, not mortality.**
- **Run rate** (last full month × 12) appears only with at least two full
  months and is labelled arithmetic, not a forecast.
- The view is kept in the URL (`/analytics?view=week|month|year&p=…`), not in
  browser storage.

## V8 — analytics per segment (owner decisions, 27 Oct 2026)
- **Analytics are per segment; the farm total is the sum of the segments.** MAIN = BAB-1 to BAB-8 (right page, big eggs, mature) and the two departed flocks in history. YOUNG = BAB-9, BAB-10, BAB-11 (left page, small eggs, started laying 4 Oct). A segment's numerator is only its own flocks' eggs and its denominator only its own birds. The whole farm is shown last, never averaged from percentages, with a note that it mixes mature and young birds. A flock with no segment set shows "segment not set" and is only in the whole-farm total (nothing is guessed).
- **Where it is stored:** `flocks.segment` (`main` | `young`, NULL = not set) and `flock_segment_history`. Moving a flock keeps its past in the old segment and counts it in the new one from the move date.
- **Ledgers:** big ledger = MAIN, small ledger = YOUNG from the first day a young flock reports (4 Oct). Before that the small ledger held graded small eggs of the main flocks, so it belongs to MAIN. Egg-stock days, build-up alerts and "days since a Farmfresh sale" are computed per segment on its own ledger.
- **Ramping up:** a young flock is "ramping up" for its first 60 days of lay (first day with eggs in the data). While ramping it is not compared with the standard and raises no low-HD alert; its card shows the last 7 days against its own previous 7 days. Mortality alerts still apply.
- **Feed:** recorded for MAIN (the one feed box covers the 8 right-page flocks). Feed per bird uses only rows that record feed and those rows' birds. The "0 feed with live birds" rule never fires on a missing (null) feed figure. Young flocks show "feed not recorded" (or "recorded on N of 7 days" when some days exist).
- **Money:** revenue is split by size (big = main, small = young). Shared costs (electricity, labour, packing, diesel, medicines) are NOT split between segments, so cost and profit are shown for the whole farm only.
- **Prices:** the owner's handwritten list is his NET selling price (BAFTA − subsidy − 0.03), stored as `bafta_rate = list + 0.03`. Farmfresh sale = `big_rate`; local sale = `bafta_rate + 0.01` (transaction type `other`, buyer "Local"). `big_rate` is generated and never inserted.
- **Names:** `flocks.display_label` is the register name since 27 Oct (BAB-1..8 right page, BAB-9..11 left page; departed: "Old BAB-1 (sold Sep)", "Old BAB-2 (to Anil farm)"). `flock_label_history` was brought in line (migration 0038) so the reader matches a photo's "BAB-3" to the right flock.

## V9 — costs, targets and plain language (owner decisions, 28 Oct 2026)
- **Small eggs, young group:** the "days without a sale" limit for the young group's small eggs is **6 days** (was 4). The main group's big-egg limit stays at 4 days. Stock above 5 days of laying still alerts for both groups. All of it is one constant, `EGG_LIMITS` in `web/lib/analytics/engine.ts`.
- **Chick cost:** the average price is **₹52 per chick** (`cost_settings.chick_cost_per_chick`). A batch costs (chicks that stayed on this farm) × ₹52 and is counted in **the month the chicks arrived** — it is not spread over laying months. The 6 Jun batch counts 737 chicks (9,263 went to Anil farm). A batch is not counted again if a chick purchase was entered by hand within a week of arrival.
- **Feed:** **₹33.33 per kg** = ₹1,500 per 45 kg bag (own mill), from 1 Aug 2026 (`cost_settings.feed_per_kg`). Before 1 Aug no price is entered, so July shows "not entered".
- **Electricity** is the whole-farm bill **including the feed mills** (Aug ₹1,00,000; Sep ₹99,080; Oct ₹58,180 for the full month). Do not add mill electricity again. A part-month is counted for the days that have data ("to date").
- **Labour** ₹3,50,000 a month (all salaries, wages, overtime); **packing** ₹4 per tray sold.
- **Not entered is not zero:** diesel, medicines, other costs, labour, electricity and the prices show "not entered" until the owner enters them or says "none this month". Profit is then labelled incomplete.
- **Age and targets:** a placement date is a placeholder only while it is the literal 2026-01-01 AND not confirmed (`isPlaceholderDate`, one rule for every screen). BAB-6 (2026-01-01, confirmed) is a real date. BAB-9, 10, 11 use their chick arrival date, which is how the breeder's table counts age (from day-old); they show the target for information while "ramping up" and are judged against it from day 61 of lay. A flock older than the table (BAB-4, week 115, table stops at week 100) says so and is not compared; its own 7-day trend alerts still run.
- **Moulting:** once any moult is recorded, only recorded moults count (no inference from feed dips). Only BAB-3 moulted (the owner says September; the 15 Aug start in the register is inferred and stays "not confirmed"). BAB-4 did not moult.
- **Sales corrections:** local sales are stored as transaction_type 'other', buyer "Local" (or the person's name), price = rate + 0.01; Farmfresh = rate − 0.03. The one-tap answers on the review screen follow the same rule. The owner's handwritten monthly price list is his NET price per egg: stored as list + 0.03.
- **Review:** July is not cleared (only August is); the July questions are shown.


## V10 — realistic target (28 Oct 2026)
- **Realistic target = the farm's own 70th percentile healthy-day ratio to the breeder's book, per group (main / young) and 5-week age band; never above the book; owner override allowed.** It is shown beside the breeder's book, never instead of it; the book stays as a neutral reference (gap shown as a plain number, no colour).
- Traffic lights are judged against the realistic target. Where a band has fewer than 28 healthy flock-days or fewer than 2 flocks the card is grey ("not learned yet for this age") and is never silently judged against the book.
- Healthy days exclude: unaccepted flagged days, moult days, the first 14 days of lay, days with more than 3× the flock's median deaths, missing eggs/birds/feed, the last 7 days of a departed flock. Feed is learned for the main group only (the young group has no feed column). Chick-arrival-date flocks use laying age = age − 18 weeks to choose their band.
- An owner override per band wins over the learned value (it is still capped at the book) and is marked "set by owner"; one button returns to the learned value.
- A 3-point fall of a band's learned HD ratio between two consecutive month-end computations raises an amber "our realistic level is slipping" alert. Sudden-drop alerts (a flock against itself) are unchanged.
- Open for the owner: 70th percentile versus median (`REALISTIC_CONFIG.percentile`).


## V11 — seasons, deaths, weather (29 Oct 2026)
- **Deaths are judged on the farm's own learned rate per season, not against the breeder's book.** The book assumes a modern controlled-environment house; this is a 25-year-old cage-battery farm in Mohali / Dandrala, Punjab. The weekly death rate (deaths in 7 days ÷ the week's average birds × 100) is learned per group, 5-week age band and season; "our usual" is its 70th percentile; amber above usual × 1.5, red above × 2.5. Guard rails: a week above the starting red is always at least amber, the learned red is never above 2× the starting red, and weeks above the starting red are not counted as "usual".
- **Starting values** (until a band has ≥ 28 healthy flock-days from ≥ 2 flocks): cool/cold/spring 0.35 amber, 0.6 red; monsoon/hot 0.55 amber, 0.9 red (% of birds per week). They come from the farm's own 2026 data and are labelled "starting values from farm's 2026 data, confirm with vet".
- **70th percentile kept** as the meaning of "a reasonable good week" (owner, 29 Oct).
- **Seasons** (one map in `REALISTIC_CONFIG.seasonByMonth`): HOT Apr–Jun, MONSOON Jul–Sep, COOL Oct–Nov, COLD Dec–Feb, SPRING Mar. A band is learned per season when the season alone has enough data, else the all-season value is used and labelled.
- **Weather from Open-Meteo** (free, no key) for Mohali (30.70, 76.72), cached in `weather_daily`, refreshed once a day by a cron and quietly after page loads, never blocking a page. Heat sentences explain a low HD or high deaths on a hot day (> 35 °C, or > 30 °C with humidity > 70%); they never change a colour. Forecast alerts: ≥ 38 °C or < 4 °C within 3 days.
- **The reference is not a published standard.** No published benchmark for Indian cage farms by Punjab climate was found; the Farm reference page says so and asks for the vet's confirmation.


## V12 — finish the app (29 Oct 2026)
- **Health alert.** A flock is "wrong" when its deaths are above its own usual (the middle value of its own last 4 weeks, never below 0.5 a day) on two days in a row (more than 1.5 × usual and at least 3 more than usual) AND its 7-day eggs fell more than 5% against the 7 days before (at least 5 rows in each week). It is raised once per episode (no repeat for 6 days; Today keeps showing it while it lasts), grouped on Today when three or more flocks qualify, and its wording is "call the vet". Constants are in `HEALTH_RULE` (one place). Tested on BAB-2, 27/28 Oct; no other flock fires.
- **Sales recipient is a label, not a price.** `sales.recipient` (Farmfresh, Local, Yash P.F. 12 / 13 / 14 farm, Yash P.F. farms, Anil farm, other) never changes a price. A sale to a Yash P.F. farm is priced like Farmfresh until the owner says otherwise (Needs owner). After a rate edit nothing is re-priced silently: the owner sees before/after totals for the day and confirms.
- **Medicines are lines, not a monthly total.** `medicine_lines` (date, medicine or vaccine, item, farm / flock / shed, quantity, cost, supplier, register photo). "None this month" is an explicit answer per month (`monthly_input_status`), so "not entered" and "zero" stay different. Only priced lines flow to Costs. Import is CSV/Excel only, with a dry run first; the same line twice in one file is refused (same date, kind, item, farm / flock / shed, quantity and unit).
- **Hand entry writes exactly what the reader writes.** `/day/enter` uses the reader's writers (`insertDailyProductionRow`, `writeFeedBox`, `writeEggLedgerSection`, sales sync) and marks the rows "manual entry" (migration 0046). It never rejects a day: figures that do not tie are saved flagged with the reason, nothing is guessed. A saved day is only replaced when the owner ticks "Replace the saved day". Birds carry from yesterday minus deaths until typed. The left page has no Feed column, so a blank feed there is not a flag.
- **Same-screen answers instead of redirects for new forms** (Medicines, hand entry, Settings button): the action returns its answer and the page refreshes itself. Older forms that redirect were re-tested and left alone.
- **Settings is the one place for background jobs.** `weather_fetch_log` records every attempt (daily job, button, page); the button allows one press a minute; errors are shown in plain words (`lib/weather/plain.ts`), the raw reason stays in the log.
- **Performance target.** 3 s on a phone connection is measured as a cold first visit on slow 4G with simulated database delay (0 / 40 / 100 ms per query, `scripts/slowdb.cjs`); no index was added because the largest table has about 1,200 rows.
- **Security posture unchanged on purpose.** No login and no row-level security were added (standing rule), but both are written up as owner decisions in `docs/SECURITY_V12.md`. The framework was upgraded to Next 16.4.3 for a critical advisory, in its own commit so it can be reverted alone.
- **Tests.** Expected values in `costs-check` / `period-check` come from the data, not from a date; `scripts/run-all.mts` is the one command (dumps its own fixtures, prints a pass/fail table).


## V14 — medicines come from one master list (7 Nov 2026)
- **Medicines come from one master list; usage is per flock.** `medicine_catalogue` holds every medicine, vaccine and farm task once, as the owner writes the name (unique on lower(name); other spellings in `medicine_aliases`; a spelling can never be another item's name, enforced in the app and by a database trigger). Register entries PICK from it (search, tick flocks); a name is never typed into a line. An item is never deleted once used: it is taken out of the pick list.
- **One line per flock, totals split by birds.** An entry ticked for several flocks writes one `medicine_lines` row per flock so per-flock reports are exact; the typed total cost and quantity are kept on each line (`cost_total_inr`, `quantity_total`, `entry_group`, `split_basis`). A total is split by the birds in each flock on that date (equal shares when a bird count is unknown, and the screen says which), with a largest-remainder split so the lines add up to the typed total to the paisa.
- **Names the owner has not confirmed are marked "to confirm", never silently assumed.** The seed uses only what the owner said: his guesses (MD as Marek's, IBD as Gumboro, LASOTA, Croyza as coryza, NDIB's purpose, the spelling of HUUESHEILD, the two lay booster items) carry `needs_confirmation`; no doses, no brands he did not give; "R6 + R8" are two HPAI items; "MAS" is an other spelling of MA5; the day-23 IBD booster is one item (standard or B2K, written in the note).
- **Boosters every 6 months, never assumed.** `vaccine_repeat_rules` (ND booster, LPAI booster, repeat 6 months, laying flocks) with the list items that count for each. Next due = last given + 6 calendar months (month ends clamped: 31 Aug + 6 = 28 Feb). A flock with no recorded date is "last date not entered" (amber), never done and never zero. Whole-farm and shed lines of older entries count for the flocks they cover. Today gets one line per vaccine plus one for missing dates (at most three lines), placed first in "may go wrong soon".
- **Chick schedule from the placement date.** The owner's 16 steps (25 rows) are `vaccination_schedule_template` (day numbers only); day 1 = the arrival date; a range such as day 18 to 20 is a window. A plan is generated automatically only for a chick batch registered from now on; for batches that already exist, and never for the current flocks (all past day 105), the owner taps "Make the plan" and ticks off what was really done with the date. Debeaking and nail cutting are tasks (list kind "management"), not medicines.
- **Import never creates silently.** The import takes list names or other spellings; an unknown name is listed with a choice (match, add as "to confirm", leave out) and Import refuses until each is answered.
- Migrations 0049 to 0051 are additive and applied to live (the V13 login tables of 0048 stay in the database, unused, as the owner decided); numbering continues from 0049.


## V15 — custom date range and flock comparison (12 Nov 2026)
- **Custom range = the same engine as week / month / year.** `summarizeRange(range, {segment, flocks})` in `lib/analytics/period.ts` is the only period engine; `summarizePeriod` (week, month, year) only picks the dates and calls it. Checked: all 81 V7 summaries (every week, month and the year × whole farm, main, young) are identical before and after, and the 18 V7 Excel/CSV period files too. HD % over a range is pooled (eggs ÷ bird-days); averages use only days with data; missing costs stay missing (never zero); profit is an estimate.
- **Dates are plain farm days (IST), both ends included, at most 366 days.** From after To = swapped, with a sentence; days after today are left out; days before the first entered day (2 Jul 2026) or after the last one are empty and the screen says "N of M days have data" plus where the data starts or ends. The default is the last 14 days that have data; the "Last 7 / 14 / 30" chips are the last days that have data, "This month" stops at today.
- **Chosen flocks use their own rows only.** With flocks ticked, eggs, birds, deaths, feed, per-flock rows, alerts and watch items are those flocks' own. Sales, revenue, costs, profit, egg-ledger breakage and the farm feed / egg stock are kept for the whole farm, so they are shown as "farm-level, not split by flock" (and left out of the files), never as zero. Ticking all main flocks gives exactly the Main group.
- **Compare = two independent engine calls.** Column A and column B are each one `summarizeRange` call with their own flock (or all flocks) and their own dates; the comparison only subtracts (B − A). A measure without a better direction (days, ages, bird counts, feed per bird, the book standard) gets no colour; totals over a different number of days get no better/worse and a sentence; ▲/▼ and the words better / worse / higher / lower are always written, so colour is never the only signal. The breeder's standard over a range is weighted by birds over the same rows as the flock's HD %, and moult days are named.
- **Align by flock age.** Week w of age = days 7w to 7w+6 after the placement date (the same age the book is read at everywhere). Both columns then cover the same weeks of age; a flock without a real placement date falls back to its dates with a sentence; the screen says which weeks each flock has rows for and which weeks both share.
- **State in the URL, no local storage.** `?view=custom&from=…&to=…&f=BAB-3&f=BAB-5` and `/analytics/compare?a=BAB-3&af=…&at=…&b=BAB-5&bf=…&bt=…&age=0` (`&wf=&wt=` for age). Links use the real flock names; the same reader (`readRange`, `readCompare`) serves the screen and the Excel/CSV download, so a file always matches the screen.
- **Charts for two ranges** draw both over the shorter length (day 1..N), A solid blue, B dashed orange (colour-blind checked), names in the legend and at the line ends, with a table of the real dates underneath.
- No migration, no RLS or login change.


## V16 — feed numbers say which period they are (21 Nov 2026)
- **Feed is always a labelled pair: the day, then the last 7 days.** A board, Day screen or flock card shows the day's own bags and g/bird first ("Feed today (19 Nov): 154 bags, 105 g/bird today"), then "Feed, last 7 days (13 Nov – 19 Nov)" with the total, the average bags a day and the average g/bird a day. A 7-day average is never shown next to single-day tiles without its label.
- **One helper, the existing numbers.** `lib/analytics/feed.ts` builds the pair from the existing per-day totals (`dayTotals`) and the existing 45 kg bag (`BAG_KG`): g/bird = bags × 45 kg ÷ the birds of the rows that record feed. The 7 days are the last 7 days with rows up to the board day (the same window as the other 7-day tiles); totals and averages use only the days that record feed and say "feed recorded on N of 7 days" when some do not.
- **A day without a feed figure is "feed not recorded", with the reason, never 0 and never a bare "–".** Week / month / range day tables say "not recorded" for such a day and the feed chart leaves a gap.
- **Days of feed stock left is unchanged** (feed box closing ÷ average box consumption over the last 7 box days); only its wording names the 7-day average.
## V17 — eggs per kg of feed (25 Nov 2026)
- **Eggs per kg = pooled eggs ÷ pooled feed kg, only days with feed.** Eggs laid ÷ (feed bags × 45 kg, the same `BAG_KG` the app uses for g/bird), for the same flocks and the same days. Over any period it is total eggs ÷ total kg, never the average of daily ratios. A flock-day without a feed figure is left out of both sides and the screens say "N of M days with feed"; no feed at all is "feed not recorded" with the reason, never 0. A day written as 0 bags counts as recorded.
- **One engine.** `lib/analytics/feedEfficiency.ts` (pure) and the period engine (`summarizeRange` → `feed.eggsPerKg`, per flock `eggsPerKgFeed`) serve the board, the flock cards, every per-flock table, Week / Month / Year / Custom, Compare and the exports. "kg of feed per 100 eggs" is the same two totals the other way round, so the two always agree (100 ÷ one = the other).
- **Shown with 2 decimals, every number with its period**: "today", "7-day (13 Nov – 19 Nov)", "this week / month / range", "(month)". More eggs per kg = better; the arrow and the word "better" / "worse" are always written next to the colour.
- **Alert "Feed is giving fewer eggs"**: per group, the last 7 days with rows against the 7 days before, both pooled; fires when more than 8% lower (`RULES.effDropPct`), only when both windows have feed on at least 5 of 7 days (`RULES.effMinFeedDays`); flocks moulting on a day are left out of both windows and named (moulting flocks are never flagged for low eggs or feed); never before 1 Sep. It is an ordinary alert (same list, card, Today "wrong now" with what to check, feedback buttons), no new framework.
- **Exports**: a formula per row (eggs of the flocks with feed ÷ (bags × 45)) and a pooled totals row; whole-farm days use only the eggs of the flocks whose feed is written.
- **Hen-housed = the breeder's definition (owner, 25 Nov).** Hens housed is a fixed number per flock: the owner's number when given (kept in `OWNER_HENS_HOUSED`, no database change), else the birds at the start of the flock's first register day when that day is inside the data (BAB-9, 10, 11: 4 Oct 2026), else a labelled stand-in (the birds at the start of 2 Jul 2026, the first day in the app). Birds moved in or out (transfers, Anil farm, unexplained moves, count corrections) change it from that day; deaths, culls and sales do not. Eggs per hen housed adds each day's eggs ÷ that day's hens housed; hen-housed % = eggs ÷ hens housed × 100 per day, pooled over a period. The BV300 hen-housed figures are shown only where the number housed is real (a stand-in misses the eggs before 2 Jul), never coloured.

## V18 — share Analytics as Excel / CSV, and FCR (28 Nov 2026)
- **FCR = pooled feed kg ÷ pooled egg kg, egg weight from the BV300 standard unless an actual weight is stored.** Feed kg = bags × 45 kg (`BAG_KG`), only flock-days with a feed figure; egg kg = eggs × the egg weight of that flock-day: a weighing stored in `egg_weight_samples` (migration 0052, additive) for that flock on the day or the 6 days before, else the BV300 standard for the flock's week of age. Over any period it is all feed kg ÷ all egg kg, never an average of daily FCRs. Every FCR says "(estimated from standard egg weight)" or "(actual egg weight)" / mixed. 2 decimals; lower is better.
- **Feed g per egg is exact** (feed kg × 1000 ÷ eggs, no egg weight needed) and is the inverse of V17's eggs per kg (g per egg × eggs per kg = 1000).
- **The book's FCR for the same flock-days** = Σ eggs × the week's own feed per egg (`current_feed_per_egg_g`) ÷ Σ eggs × the week's egg weight. `feed_per_egg_g` in the table is cumulative from week 19 (the cycle goals 121 g at week 80, 125 g at week 100) and is not used for a period.
- **No reference = no number, with the reason.** A flock-day with no egg weight (another breed, no real placement date, past week 100 where the book's egg weights stop: BAB-4, Old BAB-1) is left out on both sides and named; a flock with none at all shows the reason, never a number. Its feed per egg is still shown.
- **Alert "Feed is giving fewer egg kilos than normal"** (kind `fcr`): per group, the last 7 days with rows, FCR more than 5 % worse than the 7 days before or more than 10 % worse than the book, feed on at least 5 of 7 days; moulting flocks left out of both windows; ramping-up flocks not compared with the book. Raised on the first day and then at most once every 7 days while it lasts (the conditions as written held on 33 of 80 Main days).
- **The shared file uses the same engine and the V15 export code.** `lib/export/analytics.ts` builds it from `summarizeRange` and the same row helpers as the screen; the sheets go through the V15 builder (`addSheet`, `buildBook` for several sheets) and the Compare sheet is the V15 one (`lib/export/compareSheet.ts`) with only the ticked groups. No new SQL in pages.
- **What goes in a file is what the owner ticks, nothing else.** Eight blocks, all ticked by default. Sales and costs exist only for all flocks (with chosen flocks they are left out and the file says why). A file without the money blocks contains no word or ₹ about sales, cost or profit — so "Profit is an estimate." is printed only when Costs and profit is in the file. No empty sheet: a table needs a measure ticked with it. Missing figures are empty cells with the reason beside them, never 0; percentages are real numbers with a % format.
- **The choice lives in the address** (`/analytics/share?view=…&from=…&to=…&f=…&inc=production,feed`), not in browser storage. The board's file covers the board's 7 days (its tiles, 7-day figures and alert list cover them); a flock's file covers its 7 days up to its last day with data; Week / Month / Year stop at today.
- **Share = the phone's share sheet with the file** (`navigator.share({ files })`); a browser that cannot share files downloads it; when Safari's tap has expired while the file was made, the next tap shares the file already made. File names `yash-poultry-<view>-<from>_<to>.xlsx`; CSV is one file, or one CSV per sheet in a .zip.
- One additive migration (0052), no RLS or login change.

## V19 — feed formulas per shed, and feed cost from them (28 Nov 2026)
- **Feed price per kg for a flock on a day:** the nutritionist's formula whose shed list names the flock (by its real name, e.g. "BAB-1") and whose `effective_from` is on or before that day; when several do, the latest `effective_from` wins. Otherwise the farm default (`cost_settings.feed_per_kg`, ₹33.33 own mill since 1 Aug 2026). Otherwise "not entered", never 0. One pure function (`lib/costs/feedPrice.ts`), used by the one cost engine, so every screen, the downloads and the tests agree. It returns where the number came from ("Formula: …" / "Farm default 33.33").
- **The price used is the formula's stored delivered cost per kg** (formula ÷ (1 − 1 % loss) + ₹1.50 production + ₹0.90 bagging, as the formulator's sheet gives it), not a sum the app re-adds from the ingredient rates. The ingredient rates add up to a few paise less (rounding); the card says so.
- **Daily feed cost = each flock's bags × 45 kg × that flock's price that day; the farm's feed cost is the sum over the flocks**, never all bags × one price. A period adds its days, each at its own price; when it runs across a formula date the screens and files say "Feed price changed on 28 Nov 2026 (new formulas)".
- **Nothing before 28 Nov 2026 moves.** Every earlier day keeps the farm default (the formulas start on 28 Nov). The engine groups a day's bags by price, so a day with one price is worked out with exactly the same arithmetic as before (checked: 148 days, 93 period summaries and the share file identical, also against the `main` code).
- **The bag weight is one setting, `BAG_KG` = 45 kg** (`lib/costs/engine.ts`), used by feed cost, g/bird, eggs per kg and FCR; on-screen texts print it from there. The formula PDFs' "per 50 kg bag" column is for display only and is not used.
- **A new formula (a later `effective_from`, other sheds) needs no code change**: the loader reads every row; the rule picks the right one per flock and day.
- **A flock with no formula uses the farm default and says so** (BAB-7 for now). With no default either, its feed cost is "not entered" and the cost is marked incomplete; the other sheds keep their own prices.
- The three tables (`feed_formulations`, `feed_formulation_ingredients`, `feed_formulation_sheds`) were created in the live project by the owner's side on 28 Nov 2026; `db/migrations/0053_feed_formulations.sql` is the repository's copy (IF NOT EXISTS), applied locally only. No RLS or login change.
- **Average overheads (owner, 28 Nov 2026), Part D.** Where there is no real figure, the owner's average is used and always marked "average". Electricity: ₹40,000 a month for a month without a bill, from Nov 2026; months with a bill keep it. Diesel: ₹10,000 a month for a month without any diesel entry, from Aug 2026; October keeps its real ₹29,000. Miscellaneous: ₹30,000 a month from Aug 2026, one line "Miscellaneous (average)" covering vaccines, repairs, transport, vet and anything else. A real "other" purchase entered is counted on top, so only costs outside the average should be entered there.
- **Medicines and vaccines are inside the feed price** from `medicine_vaccine_in_feed`'s date (28 Nov 2026). They show "included in feed price", not ₹0 and not missing. A medicine bought separately and entered is still counted. Extra cost comes only from a top dressing (cost type `top_dressing`, per month), which is not built yet.
- **Interest and top dressing are "not entered" until the owner enters them** (`interest_month`, `top_dressing`, per month). They are not counted as missing; the profit says "before interest, top dressing (not entered)". **There is no rent (owner, 28 Nov 2026): no rent line is shown anywhere** (screens, downloads, notes), and the engine has no rent cost at all.
- **Monthly costs are counted per calendar day, up to today.** Each day carries 1/(days in the month) of labour, electricity, the diesel average and the miscellaneous average, including a day without register rows. A month still running is charged its days so far, and the screen says so. Nothing is costed before the app's first record (2 Jul 2026) or after today.

## V20 — the phone bottom bar stays at the bottom (28 Nov 2026)
- **Nothing on any page may be wider than the phone's screen.** On iPhone Safari, a page wider than the screen widens the layout viewport and drags the fixed bottom bar away from the bottom. Every overflow is fixed where it starts. Grid columns are `minmax(0, 1fr)`, never a bare `1fr`, which cannot shrink below its widest word. Flex children that hold text get `min-width: 0`. Long words and codes wrap. A raw database code is never shown to the owner. `overflow-x: clip` on html and body is only the last safety net; `clip`, not `hidden`, so sticky headers keep working.
- **The bar sizes its items to their labels.** It is a flex row, each item at least 44 px wide, so "Analytics" shows in full at 360 px. A label that still does not fit (with very large text) ends in "…" and never makes the bar wider than the screen. The label is 0.68 rem. The bar is a direct child of `<body>`, so no transformed or clipped parent can move it (no portal needed). Pages keep room under their last card for the bar and the phone's home-bar area.
- **Every text box, number box, date and list is at least 16 px.** iPhone Safari zooms in when a smaller one is tapped and stays zoomed, which also takes the bar off the bottom. `-webkit-text-size-adjust: 100%` stops Safari enlarging text by itself when the phone is turned.
- **`scripts/layout-check.mts` guards this.** It opens every page at 360 and 390 px with an iPhone user agent, also with the Share menu open and the Feed formulas ingredient tables open. It fails on any of these:
  - the page is wider than the screen;
  - the bar is not at the bottom, at the top, middle or end of the page;
  - an item is under 44 px, or a label is cut at normal text size;
  - the bar is inside a transformed or clipped parent;
  - the end of the page is under the bar;
  - a field is under 16 px.

  It needs the app running and is listed as skipped otherwise.


## V21 — the app's alerts on WhatsApp (28 Nov 2026)
- **Channel: Meta's WhatsApp Cloud API** (owner, 28 Nov 2026), not Twilio.
  - Calls: `POST https://graph.facebook.com/v23.0/{WHATSAPP_PHONE_NUMBER_ID}/messages` with `Authorization: Bearer {WHATSAPP_TOKEN}`. The version is one constant (`GRAPH_VERSION`, `lib/whatsapp/send.ts`).
  - Only approved templates are sent: a business may start a conversation only with a template.
- **Four settings, none with a default, all read only from the environment:**
  - `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`: needed to send.
  - `WHATSAPP_ALERTS_ENABLED`: only the exact text `true` sends. Anything else, or nothing, is a **dry run**: deliveries are written as `dry_run` and the log says "dry run: would send N alerts to M recipients".
  - `CRON_SECRET`: the job refuses to run (503) while it is not set. This is unlike the weather job, which runs without it, because this job can message people.
  - The app never sets them; the owner adds them in Vercel (`docs/WHATSAPP_SETUP.md`).
- **The alerts are the engine's own** (`alertsFor`): the same alerts and rules as the Analytics board, including V18 FCR. There is no second set of rules.
  - Each alert now also carries its numbers (`facts`), so a message can be short: "BAB-4: 21 birds died on 16 Nov (usual 9)". No rule, number or key changed.
  - A run takes the alerts of the **latest day with figures** (the board's as-of day), and only when that day is today or yesterday in India time. When the register stops, old alerts are not sent again; the evening reminder covers it. A day entered late, behind a newer day, is not sent on its own (it is on the board).
- **One message per person, template `farm_alerts_summary`**: header date; body = number of alerts + the list.
  - WhatsApp does not allow a new line, a tab or more than 4 spaces in a row inside a template variable. So the list is **one line**: "1) … • 2) … • 3) …".
  - "Both" puts each alert as "English / Hindi" in the same item. It cannot be "the Hindi line right under it". "Both" uses the English template; its fixed words are English. "Hindi" uses the Hindi template.
  - Meta numbers each template part from `{{1}}`, so the body's variables are `{{1}}` (number) and `{{2}}` (list). The header's `{{1}}` is the date.
- **Trimming:** newest alerts first; the list stays under 900 characters (WhatsApp allows 1,024 for the body).
  - The oldest alerts are left out whole, never cut mid-sentence, and the message ends "and N more in the app" (Hindi: "और N अलर्ट ऐप में").
  - Left-out alerts are recorded as `counted` and treated as sent.
- **De-duplication: an alert key is sent to a person once,** and again only when it got worse. "Worse" is per type, bigger = worse: deaths, eggs-per-100 drop, fewer days of feed, days of eggs in stock, % worse for feed per egg or FCR, and so on (`severityOf`). The severity is stored with each delivery.
  - Asked: "within the last 24 hours". Built: no time limit. Each key already carries the alert's date, so new days are new keys anyway. With a 24-hour window, yesterday's alerts would come again tonight whenever today's figures are late.
  - Dry runs are compared only with dry runs, real sends only with real sends. So switching on sends the current alerts even if a dry run "would have" already.
- **Failures:** the error is written down with any number hidden (7 or more digits), then the message is retried **once after 30 seconds** in the same run.
  - Asked: 10 minutes. A job on Vercel cannot wait that long; it has `maxDuration` 60 seconds.
  - Still failing → `failed`. Only `sent` and `counted` stop a resend, so the next run includes those alerts.
  - When the token or id is missing there is no wait and no retry, only "Not set in Vercel: …".
  - The job never throws; a failure cannot break a page or the weather job.
- **No-figures reminder (`farm_no_entry_reminder`):** evening run only (India time 14:00 or later). It is sent when the day has no Daily Production rows and no register photo waiting, being read or needing review. It goes once per date per person.
- **Schedule (`web/vercel.json`):** two entries for the same address, `0 3 * * *` and `0 15 * * *` UTC = 08:30 and 20:30 India time (UTC+5:30; checked). The weather job stays at `30 0 * * *`.
  - On Vercel's free (Hobby) plan a job may start any time within its hour, so up to about 09:29 and 21:29.
  - Vercel's limits page could not be read from here. If the plan refused three jobs, the deploy would say so; the two WhatsApp runs could then be one.
- **Phone numbers are personal data:**
  - typed in by the owner only, checked (+, country code, 8–15 digits; +91 must be 10 digits starting 6–9; spaces and 00 accepted) and stored as `+91XXXXXXXXXX`;
  - never in git, a log, a URL, the job's answer or a page: the screen shows "•••• 1234", and a changed person's form has an empty number box (empty = keep);
  - **live, both tables are locked** (owner's side, reported 29 Nov 2026): RLS on with no policies, so the public (anon) key and browser users can read or write nothing in them. The app's server connection (Supabase's pooled string) signs in as `postgres`, which bypasses RLS (checked live: `postgres` has "bypass RLS", RLS is not forced on these tables), so the app and the job work as before. "Add a person" working on the live app confirms it. The repository's `0054` does not switch RLS on (V21 does not touch RLS), so a local copy has them unlocked.
- **Tables (migration 0054, additive):**
  - `alert_recipients`: the asked columns, plus `farm_code` (like every table) and one row per number.
  - `alert_deliveries`: the asked columns, plus `farm_code`, `severity` (for "unless worse"), `kind` and `alert_date` (for the list on the screen). Status is `sent`, `counted`, `failed` or `dry_run`.
- **Test message:** the summary template with "TEST" in it, to one chosen person. It works as soon as the token and id exist, even while sending is off, and says plainly what is missing.
  - At most one a minute and 20 a day. The screen has no login yet, like every screen, so the limit stops anyone with the app's address from using it to send many messages.
- **Deaths on 22 Nov (BAB-4) and 25 Nov (BAB-6) raise no deaths alert under the current rule.**
  - BAB-4: 15 deaths against its usual 11.6 a day; the rule needs more than 2×.
  - BAB-6: 6 deaths is 0.093 % of 6,454 birds; the rule needs more than 0.1 %.
  - So those days' messages hold only that day's other alerts. The rule was not changed.


## V22 — Anil farm as a second farm (3 Dec 2026)
- **The farm is chosen per request, by a cookie** (`farm` = `YPF`, `APF` or `ALL`, kept 400 days).
  - `lib/farmRequest.ts` reads it on every request. Nothing is kept between requests (no module-level "current farm"), so two people on two farms never see each other's choice.
  - No cookie or an unknown value = Yash farm, as before V22.
- **`lib/farm.ts` is the only file that spells a farm code.** Everything else uses `YASH`, `ANIL`, `FARM_CODES`, `FARMS[...]`, `WEATHER_FARM` or the farm from the request. `scripts/farm-code-check.mts` (in `run-all`) fails if a code appears anywhere else in `app/`, `lib/`, `components/`, `scripts/` or the top-level files. Database migrations are history and are not checked.
- **Every loader takes the farm as a required argument** (no default), so a forgotten farm is a type error, not Yash's data on Anil's screen. Saves get it from `writeFarm()`, which refuses in Both.
  - A save that names flocks checks they belong to the farm on screen (`assertFlocksOnFarm`); an id from the other farm is refused.
  - Updates and deletes by id say `farm_code = $farm` where the row comes from a link or a form, so an old link cannot change the other farm's row. The few that do not take their ids from a read that was already limited to the farm.
- **Both is look-only.** Today, Analytics and Records show the two farms side by side and a total row. Totals add only what both farms have; a blank stays blank, never 0. Every other screen shows "Choose Yash farm or Anil farm first" with the two buttons. Every save refuses with the same words; downloads too.
- **The switch:** three big buttons in the top bar (Yash farm · Anil farm · Both), and a slim strip in the farm's colour with its name that stays at the top while scrolling. Yash farm green `#1d6f42`, Anil farm blue `#1f5a96`, Both grey. A save message starts with the farm ("Anil farm: Saved.").
- **The egg rate is shared** (`daily_egg_rates` has no farm). Saving a rate makes the missing sales for both farms. Everything else is per farm.
- **Costs per farm, never copied:** the Purchases & costs screen shows the farm's own costs in force. A cost the farm has never entered is "not entered", and profit is left blank with the reason, never 0 and never Yash's figure. The downloads follow the same rule: every profit cell, the totals row and the per-row formula are left out, and a note says "PROFIT LEFT BLANK: … has never been entered for this farm … Enter it on Buy → Purchases & costs." (A formula left in would bring a number back as soon as the file is opened in Excel.) Anil farm's rows are the ones already live: chick ₹52, diesel ₹5,000 a month (average), electricity bills Sept ₹49,540 and Oct ₹29,090 then ₹20,000 a month (average) from 1 Nov, feed ₹33.33 a kg, labour ₹1,75,000 a month, medicines in feed, miscellaneous ₹15,000 a month (average), packing ₹4 a tray. Anil farm has no feed formulas, so all its feed is ₹33.33 a kg. Yash farm's costs and formulas are as before.
- **A move between the farms is one row, on the farm where it was seen** (`flock_movements`, type `transfer_out` / `transfer_in`, the other farm's name in `buyer`). The other farm's screens show it from that same row ("from Anil farm" / "to Yash farm"); it is never written twice. Chicks given to the other farm stay on the giving farm's batch (`to_anil_farm_count` now means "to the other farm") and show as arrivals on the other farm's Flocks → Batches. A move is never a death and never a sale unless the owner marks it so.
- **Anil farm's sale rule (owner):** up to 500 trays (15,000 eggs) in a sale = local at rate + ₹0.01; more than 500 trays = Farmfresh at rate − ₹0.03. Asked: "about 400 trays or less is local (450 is local), more than 500 is Farmfresh, 400–500 is local", so the line is 500 trays. Yash farm keeps its own rule (150 eggs or less is local). *(Replaced in V22b for Anil farm: the app reads the stored type; see V22b below. Back in V22c for new Anil sales in both ledgers, with Javed always Farmfresh; see V22c below.)*
- **Anil farm's feed box is four stocks** (Layer, New bird, Chick, Grower), one `daily_feed_bag_stock` row each with the stock in `flock_group`; closing is mill (F) + shed (S).
  - Days left, the shortfall alert and the consumed-vs-flock-rows check are worked out per stock. The board shows the lowest stock and names it ("Layer feed stock is 0.8 days"). The low-feed alert and its WhatsApp line name the stock.
  - FCR uses the bags the flocks ate, so it is the same with one box or four.
  - Enter a day by hand does not save a single box for Anil farm; it points to Feed bag stock, which starts the day with a card per stock.
  - Yash farm's one "ALL" box is unchanged.
- **Roman labels** (BAB-I … BAB-IV) are stored as written and sort by value. Two flocks with the same label are told apart by their shed: "BAB-II (Shed 5)".
- **A flock kept in two sheds is two rows** (Anil farm's register: BAB-II in Shed 5 and Shed 2). Add a flock now refuses the same label only in the same shed, or when a shed is missing (the two rows could not be told apart). Before V22 any second active flock with the label was refused, so the owner could not add the second row. This applies to both farms; Yash farm's labels are all different, so nothing changes there.
- **Breed:** the BV300 comparison uses the flock's own breed. A flock with no breed says "breed not set" and is not compared with a book.
- **Alerts and WhatsApp per farm:** every alert line starts with the farm ("Anil farm: …"). The twice-a-day job runs every farm with figures and sends **one message per person**, with a part per farm: "Yash farm: 1) … • 2) … | Anil farm: 1) …". The evening reminder names the farm(s). Each farm has its own list of people; to get both farms' alerts, a person is added on each farm with the same number. The two templates do not change.
- **Weather is shared:** one record (kept under Yash farm, `WEATHER_FARM`) serves both farms, which are next door.
- **Left as they are (noted for later):**
  - The egg-stock "missing page" check expects a big and a small page every day, as Yash farm's register has. Anil farm's register format is not known yet.
  - Feed formulas match flocks by label; a duplicate label shown with its shed would not match a label formula (Anil farm has none).
  - Some words are still Yash farm's: the words "right page / left page" for the two groups (Enter a day by hand, the download), the egg-sale recipients "Yash P.F. 12 / 13 / 14 farm" (Sales), and a note "(BAB-9, 10, 11)" in the download.
  - Feed alerts for the Chick and Grower stocks are filed under the main segment.
  - Anil farm's medicine list starts empty.

## V22b — Anil farm as its real register is written (3 Dec 2026)
Real Anil farm data (1 Sep – 2 Dec 2026) was entered by hand into the live database. These points come from that register. Same branch and PR as V22 (draft).
- **Feed stocks in the register's order: Layer | New bird | Grower | Chick**, on every screen, alert and download (`FEED_STOCKS` in `lib/feedStocks.ts`). The stored values (`LAYER`, `NEW_BIRD`, `GROWER`, `CHICK`) are unchanged.
- **Which flocks eat a stock comes only from the link table** `daily_feed_bag_stock_flocks` (for Anil farm now: Layer = BAB-I + BAB-II, New bird = BAB-III, Grower = BAB-IV, Chick = none). Nothing is worked out from names, sheds or dates.
- **Anil farm's feed check:** Layer + New bird used, added together, against the feed on the flock rows linked to those two stocks. Grower and Chick are never compared with flock rows, and the screen says so: the grower flock's feed is often blank on the page, and Chick feed goes to the chick batch. Feed days left, the low-feed alert and FCR are per stock (Analytics → Feed stocks lists each one, with the flocks that eat it). A stock with no linked flock gets days left but no FCR, and says why.
- **Where a flock is written is never fixed in code.** BAB-IV was on the left page until 1 Dec and is on the right page from 2 Dec; the page is kept only as a note on the row (`page_notes`), shown on the Day screen.
- **Anil farm's egg check is whole-farm** (`eggLedgers: "farm"`): big laid + small laid = the eggs on all the flock rows of the day, wherever a flock is written. Yash farm's page-by-page check is unchanged. No flock checklist on the Egg stock screen. (Corrected in V22c: each row has one egg figure, the flock's total, which goes to the ledger of the page the flock is written on. V22b's words "big laid (eggs I)", "small laid (eggs II)" and the screen names "eggs I / eggs II of every flock row" were wrong; the check itself was right.)
- **A two-shed flock is one row** (`shed_code` "5+2", "1+6"), with the per-shed detail in `page_notes`; the Day screen says "one row for sheds 5+2" and shows the note. Sheds: BAB-I = 3, BAB-II = 5+2, BAB-III = 1+6, BAB-IV = 4.
- **Page totals are not checked.** The supervisor's totals are sometimes wrong; the app shows the sum of the rows and never flags the written total.
- **Group names on Anil farm:** "Main flocks" and "Young flocks" (Yash farm's "(big eggs)" / "(small eggs)" would be wrong: on Anil farm a flock's eggs go to the big or the small ledger by the page it is written on, and a flock can move between the pages; V22c corrected V22b's "every Anil flock row has eggs I and eggs II"). Eggs sold are kept for the whole farm, not per group.
- **Current views show active flocks only** (`status = 'active'`): the sold "BAB-I (old, sold Sep 2026)" is not on Today or in the current group cards; Analytics lists it once under "Flocks no longer on the register". History (past days, month views) still has its rows.
- **Chick deaths are counted by batch, never by the written name.** The register writes a batch's deaths on a line whose name changes as the birds grow ("Chicks" until 16 Nov, "Grower" from 17 Nov for the batch that arrived 14 Sep), and the same name can belong to another batch (an older "Grower" batch with no card). So:
  - New column `chick_daily_mortality.chick_batch_id` (**migration 0055, additive**: one nullable column and an index). A row counts for a batch only when it is linked to it.
  - Flocks → Chick batches suggests a batch for each stretch of a line **only when the rows point to one batch**, says why, and counts nothing until the owner taps Link (or "Link all as suggested"). Unlink undoes it. Only rows not yet linked are ever changed, and only to a batch of the same farm.
  - What points to one batch: a new row that starts up to 3 days after a batch arrived (and that batch has no line yet); the same written name a few days earlier; the same row the day before under another name; or the only batch in the chick shed that day.
  - When more than one batch could fit (Yash farm in July – September: the 23 May and 6 Jun batches were in the shed together, and only the margin notes say which row was which), nothing is preselected: the line is under "Choose the batch" and never in "Link all". The app does not read the margin notes to decide.
  - Rows with no batch are fine: they stay in the farm's chick deaths and are listed as "Deaths with no batch card".
  - The death numbers are always the register's own (owner decision). Linking never changes them and no other source replaces them.
  - Enter a day by hand keeps a line's batch link when the line goes on (from the latest earlier row with the same written name within 7 days, while the batch is still in the shed). The note (`chick_batch_note`) is kept only when the same day is saved again: a note is that day's own register text (on Yash farm often a reading remark like "Second row, read as 202."), so it is never copied to another day.
  - Before 0055 is applied, every page works: suggestions show, and Link says the database needs 0055 first.
- **Chick feed per batch only through a link:** a batch shows Chick / Grower feed only from feed boxes linked to the batch's flock (`resulting_flock_id` or `flocks.chick_batch_id`), from its arrival. Otherwise it says "Chick feed: not linked", with nothing guessed.
- **Ledger categories:** `labour_take` (named people and "Lever gay") and `cross_farm_adjustment` ("Yash (+)" / "Yash (-)") are read as stored. The month / week views split "labour take, gifts and other" into labour took N, eggs moved between the farms (out to / in from the other farm, net) and gifts and other. The egg move shows on both farms' books (Sales → "Eggs moved between …"; Egg stock for the day). It is display only: the totals stay as before, so Yash farm's numbers do not move.
- **Anil farm's sales: the stored type is read, never re-derived** (`localSaleMaxEggs: null`). A ledger line's category decides: `sale` = Farmfresh (rate − ₹0.03), `local_sale` = local (rate + ₹0.01). The owner's rule (up to 15,000 eggs local, above Farmfresh; Javed is Farmfresh, everyone else local) is already in the stored rows (Javed's 14,400 stays Farmfresh). This replaces V22's 500-tray rule for Anil farm; it can be put back by setting `localSaleMaxEggs` in `lib/farm.ts`. (Replaced in V22c: new Anil sales use the owner's size rule; stored sales still stay as stored.)
- **Sales rows only from the big-egg ledger on Anil farm** (`saleLedgers: ["big"]`), as in its books. Saving a rate (which makes missing sales for both farms) never creates a sales row for an Anil small-ledger sale line. Yash farm: both ledgers, as before. (Replaced in V22c: small-egg sales are revenue on both farms.)
- **The shared rate is used as stored.** For Anil farm the stored rate is already the net rate; no subsidy or other maths is added for it.

## V22c — two corrections for Anil farm (4 Dec 2026)
Same branch and PR as V22 (draft). No migration; the stored data is not changed.
- **Eggs on an Anil flock row (owner, checked on the real 20 Nov 2026 page):** each row has one egg figure, `daily_production.eggs_total`, the flock's total for the day. Its eggs go to the big or the small egg ledger by the page the flock is written on: right page = big (on 20 Nov BAB-I + BAB-II + BAB-III = 5,370 + 11,550 + 11,850 = 28,770), left page = small (BAB-IV, 6,450, until 1 Dec; from 2 Dec BAB-IV is on the right page and in the big ledger). The check is: the sum of the flock totals = big laid + small laid. V22b wrote "eggs I = big ledger, eggs II = small ledger"; that was wrong, and every such word (screens, comments, docs, PR) is corrected. The check and the stored data were already right, so only words changed. Yash farm's photo reader keeps its own `eggs_ii` (the "II" column of Yash farm's register), which is a different thing.
- **Small-egg sales are revenue (owner, 4 Dec 2026)** on both farms, with the same price rule as the big ledger. Every revenue figure (Today, Month, Analytics, Records, downloads) already read all of a farm's sales rows with no grade filter, so the stored grade-small rows were counted; the "small-egg ledger sales add no revenue" rule (`saleLedgers`) and its notes are removed, and a new sale line in either ledger gets its sales row (Egg stock, Enter a day by hand, saving a rate, the Flagged one-tap).
- **Anil farm's rule for a new sales row** (`saleRule: "size"`, `farmfreshBuyers`, `localSaleType` in `lib/farm.ts`), big and small ledger alike: a named Farmfresh buyer (Javed, whole word only) or a label naming Farmfresh is Farmfresh (`sale_farmfresh`, rate − ₹0.03) at any size; anyone else up to 15,000 eggs (500 trays) is local (`local`, rate + ₹0.01), more is Farmfresh. The ledger line's category is not used on Anil farm. Yash farm's rule is unchanged (`saleRule: "category"`, 150 eggs, type `other`).
- **A stored sales row is never re-typed or re-priced by this rule:** the live rows stay as they are.
- **No rate:** the rate of up to 3 days before is used ("rate not updated"), as for the big ledger. With none, the row is saved with no price, Egg stock says so in plain words, and no price is made up. Saving the rate later does not price it (as before, on both farms); the owner re-prices the day (Sales → Re-price; Egg stock links to it).
- **Sales on Anil farm** shows big and small eggs sold apart (eggs and ₹), both counted as revenue (whole farm = big + small).

## V23 — phone screens without overlap, simple Meds, prices fill in by themselves (4 Dec 2026)
Branch `claude/v23` from `main` (after PR #35), draft PR. One additive migration, **0056** (not applied live; shown in the PR first). No RLS / auth / password change, `READER_V2_ENABLED` not touched, no environment variable or secret set. Tested on the local copy only.

**A. Nothing on top of anything on a phone**
- **The overlap test is part of `layout-check`** (so it is in `run-all`): every page × Yash farm / Anil farm / Both × 360, 390, 430 and 820 px, Chromium (and WebKit with `ENGINE=webkit`). It fails when two pieces of text that are not parent and child overlap by more than 2 px both ways ("TEXT ON TEXT"), when a box that hides what does not fit cuts text without an intended "…" ("TEXT CUT"), and when text runs out of its button, chip or table cell ("TEXT OUT OF ITS BOX"). Only what can be seen counts: text scrolled out of a list box, text in a closed section, text hidden for screen readers is not compared. `OVERLAP=0` turns it off. It also fails when the farm buttons are not in one row, the page chips take more than one row, or the top of the screen is taller than 140 px on a phone. On `main` it failed on Analytics / Today / Records with Both (360–430 px) and on Yash farm's Meds (all widths); it passes after the fix.
- **Two-farm figures (Both):** one small card per measure (Birds, Deaths, Eggs, Trays, Revenue, Costs, Profit), three lines each (Yash farm, Anil farm, Total), the number on the right, wrapping allowed, no fixed widths, below 700 px. From 700 px (iPad) the table, laid out by its content (`table-layout: auto`, no 34 % first column, numbers never broken), in a box that scrolls sideways rather than overlap. The cause on `main` was `table-layout: fixed` with `overflow-wrap: anywhere` and an upper-case heading wider than its quarter of the width. Only one of the two is displayed (the other is `display: none`, so a screen reader reads it once).
- **Records (Both), eggs and deaths per day:** 14 days × 4 columns; kept as a narrow list sized by its content (not 14 cards), scrolling sideways if ever too narrow.
- **Meds list rows (the older entry form):** the list box was a grid with `max-height` and each row `min-height: 44px`; a grid that must fit a fixed height sizes `auto` rows to their *minimum* (44 px), so two-line names ran into the next row. Rows now take their full height (`grid-auto-rows: max-content`), at least 56 px, 0.45 rem apart.
- **Top of the screen on a phone (below 900 px):** the farm buttons alone in the first row (the chosen one white with the farm's colour); the farm's name stays in the slim strip under the bar (20 px on a phone), which stays at the top while scrolling; the brand line is hidden on phones (still read by screen readers) because it repeated the name. The page chips are one row that scrolls sideways with a fade and "›" at the edge while there is more (and "‹" once scrolled), and the chip of the open page is scrolled into view. Header + chips + strip: 131 px instead of 203 px (measured at 390 px).

**B. Meds, simple (owner, 4 Dec 2026)**
- **The plan is the owner's own:** `vaccination_schedule_template` (migration 0051, as edited since in the app), read for the farm named in `FARMS[farm].vaccinePlanFrom` (`lib/farm.ts`). Only Yash farm has a plan stored, so **Anil farm uses Yash farm's plan** (to confirm). Nothing is invented: no step, date or vaccine is added by the app.
- **A step's row** in `vaccination_schedule` (one per batch and plan step, unique index from 0051) is made the first time something is recorded for it; there is no "make the plan" step any more.
- **Colours (always also in words):** Done (green, with the date) · Not given (grey, with the reason) · Due now (amber: from 3 days before the step's day to 3 days after its last day) · Overdue (red: 4 to 7 days after its last day, nothing recorded) · Not recorded (grey: more than 7 days after, nothing recorded; buttons "It was given (enter date)" and "Not given") · Coming (plain). "Red counts only for steps due in the last 7 days."
- **Which batches are listed:** every batch still in the chick shed, and any batch up to 30 days after the plan's last day; older batches behind "Show older batches too". A batch registered more than 30 days ahead appears when it is near.
- **"x of N done"** counts every step of the plan, farm tasks (debeaking, nail cutting) included.
- **A tap saves at once** (server action, then the row turns green); **Undo** for 10 seconds writes back what was there before (another save, also named by farm). "Wrong? Change it" corrects a date or takes a step back to nothing.
- **Writes go to the chosen farm only;** the batch must be that farm's. In Both (or with the other farm chosen) the checklist is look-only with "Choose Yash farm or Anil farm first" and a button to switch to the batch's farm. Switching farm on a batch page goes back to Meds.
- **Booster / top dressing given** is stored in `medicine_lines` (V12): the whole farm = one line with scope `farm`; ticked flocks = one line per flock sharing an `entry_group`. No quantity, no cost. The pick list is the names this farm already wrote (latest first) and the plan's repeat-rule items. **Edit** = the new entry is saved and the old one hidden, in one transaction. An entry with a quantity, a cost or a shed (from the older tools) is changed in the older tools so nothing is lost.
- **Hidden, never deleted:** migration 0056 adds `medicine_lines.deleted_at`; "Remove (entered by mistake)" here and the older tools' Delete buttons now set it (the old hard `DELETE`s are gone). Every read of `medicine_lines` (registers, costs, booster table, catalogue counts, the import's duplicate check, fixtures) skips hidden lines. Reads go through `to_jsonb(...)`, so every screen works before 0056 is applied; the three things that need it (Not given, Edit, Remove) say so in plain words until then.
- **"Not given"** needs 0056 too: `vaccination_schedule.not_given_reason` (short text) and `not_given_at`.
- **Taken off the Meds screen** (kept, unchanged, under "Older medicine tools" `/medicines/older`): the searchable list and "add a new one", the group buttons, the per-flock "Enter the last date" booster cards, the legend, the amber "last booster date is not entered" banner, "Import many lines from Excel", and the month register. The flock page no longer shows the 6-month booster lights.
- **Alerts:** Today shows only overdue chick vaccination steps (rule above, one line per batch, naming the farm). **Turned off:** "The last booster date is not entered for N flocks"; "ND booster / LPAI booster is overdue / due within N days" (layer boosters every 6 months); the chick plan's "due now or within 14 days" lines and its overdue lines by the old rule (any step past its day). **WhatsApp:** it only ever sent the analytics alerts, never medicine alerts; unchanged.

**C. Prices fill in by themselves (owner, 4 Dec 2026)**
- Saving a daily egg rate (typed, pasted SMS, screenshot) prices every `sales` row of that day, and of the next 3 days that have no rate of their own (the same carry as before), on both farms, that has **no price and no amount**, eggs > 0 and a priced type (`sale_farmfresh` → rate − 0.03; `local` / `other` → rate + 0.01; the type stored on the sale decides, so Anil farm's size rule and the Javed rule stay as they were when the row was made). The net rate as stored is used. Gifts, staff eggs and wholesaler rows have no rate rule and stay unpriced.
- A price already there is never changed. **A corrected rate** (a rate replacing another for that day, own or carried) re-prices nothing by itself: the sales whose price equals what the old rate gave are counted, and the screen asks "N sales were priced with the old rate: re-price them?" with one button. A price typed by hand that differs from the old rate's price is never counted (one that happens to equal it would be, and is still only changed if the owner presses the button).
- The answer: "Rate saved. 12 sales priced (Yash farm 7, Anil farm 5)." or "No sale was waiting for a price." Sales → Re-price stays as a backup.

## V24 — Analytics: one clear story per farm, and a real "Both" view (26 Dec 2026)
Branch `claude/v24` from `main` (after PR #36), draft PR. No migration. No RLS / auth / password change, `READER_V2_ENABLED` not touched, no environment variable or secret set. Tested on the local copy only. No calculation in the engine changed (`usualDeathsPerDay` is exported, nothing else).

- **Answer first, then proof.** Every Analytics view (Day, Week, Month, Year, Dates; one farm and Both) has the same order: the answer → Needs you → Money and stock → Flocks, worst first → Trends → Details (closed). A fact is shown once; a later block links up to it ("This needs you: see … above ↑"). The long intro became `/analytics/help` ("How to read this page →"), which also holds what the Both intro said.
- **The three words** are OK (✔), Watch (⚠) and Act (✖), always icon + word + colour, never colour alone.
- **The verdict sentence is built by a rule** (`verdictSentence`): eggs (normal / a little low / well below target) from the worst group, then deaths (above normal / high) and egg stock (building / piling up) only when not OK, then "N things need you today" (or "on 20 Dec", "Nothing needs you today"). The word is the worst of these and of Needs you's top item.
- **Three numbers per group:** eggs per 100 birds (7 days; a period: the period), deaths per 1,000 birds a week, days of egg stock. Each with one meaning line and a "Why?" saying what it is compared with. A period is compared with the period of the same length just before it.
- **Meaning lines (`lib/analytics/meaning.ts`)** use only numbers the engine already has. Eggs: a change of less than 1 egg per 100 birds is "about the same"; falling, low but steady and coming back up are worded differently. Deaths: against the same birds' own 4 weeks before (a flock: the engine's normal, or its starting limits when not learned, named as such); rupees only when the cost of a bird is known (it is not entered, so none are shown); a sick flock is "worth a vet look", never a diagnosis. Stock: 1 to 3 days is normal, with the egg rate's direction. Feed: within 10% of the flock's own normal is normal; "not recorded" when missing. Cost: money left per tray of 30 eggs (revenue per egg sold vs cost per egg laid), always "estimate"; when fewer eggs were sold than laid it says so. A missing reference says "no reference to compare". A group line names each low flock with its own figure and the target it is judged against ("BAB-10 at 66.4 (our target 87.3)"; "the book" when ours is not learned).
- **Needs you** is one list: alerts, flock cards, the watch list ("What can go wrong next"), open flags, money and missing inputs, merged by (flock, cause). The strongest wording wins; every alert behind an item stays with it, so "This was real / noise" and "Reviewed" work as before. Rank: animals at risk → money at risk → eggs slipping → figures to check; inside a rank Act before Watch. 5 shown, "Show all (n)". Empty: "Nothing needs you today". The engine's alert dates are shown as "25 Dec 2026".
- **A period's Needs you** is the board's as of the period's last day with figures, said in words with "Open that day →". Open flags are today's list, so they show only on a period that reaches the latest day.
- **Money and stock** for the day and the last 7 days (the day alone often has no sale); not entered stays "not entered"; "Profit (estimate)". The money-at-risk item and the per-tray line use the last 7 days.
- **Flock rows** are compact (name, age, eggs per 100 birds with the gap to our target as number + icon + word, deaths per 1,000, a 14-day sparkline) and open for the rest. Flocks that left are in a closed list. The month table under Details lost the HD and deaths columns (they are in the rows) and becomes cards below 560 px.
- **Trends:** 4 inline SVG charts, 14 days, the day shown marked "┆", labelled axes, a meaning sentence each. On Both the second line is dashed with square marks, so the two farms are told apart without colour. Big numbers count in lakh or thousands and the caption says so ("eggs a day, in lakh"), never "2L" / "15k". No chart library.
- **Both:** one line at the top (read-only, choose a farm to change anything, each farm's last day with figures); each farm's answer side by side; "Look at X farm first because …" (the farm whose top item ranks first; on a tie the one with more items of that rank; the other farm's top item is named on a tie); one Needs list tagged by farm, look-only, with "Open on X farm →" (switches the farm and opens the item); the farms compared per bird or per egg, with the difference in words (under 2% is "about the same") and notes when it is not fair (ages 10+ weeks apart, feed not recorded, costs never entered, unpriced eggs); one shared egg rate; Day / Week / Month / Year / Dates with ← → and the change against the period before. Writes stay disabled.
- **Share / Download** opens with an "Answer" sheet in the screen's order, made by the same functions as the screen (whole farm only; the other sheets are unchanged).
- **Layout check:** a fold inside a closed fold is not on screen, its title included (the check had measured it as if it were). `OPEN=1` opens every fold first.
- **V24 fix, egg stock in days (owner, 26 Dec 2026):** days of egg stock = a ledger's closing balance ÷ the eggs added to that SAME ledger a day (`daily_egg_stock_summary.total_eggs_produced` of the section, the average of its last 7 days up to the day, the day included). Not the eggs of a group's flocks and not a flock list: a flock's eggs go to the ledger they are written into (on Yash farm the young flock BAB-11 lays big eggs and is counted in the big ledger since 14 Dec). The small ledger gets the same rule when it has a balance that day; a small ledger with no row or a 0 balance is not shown. The two ledgers are never added (before, a group with both ledgers, i.e. Anil farm and Yash farm's main flocks before 4 Oct, added them). Fewer than 3 days of "produced" figures in the 7, or nothing added: "not enough days to tell", never a number. A ledger is shown with the group `ledgerSegment` gives it (display only). One function, `ledgerStock` / `ledgerStocks` in the engine, is used everywhere the days appear: the answer, Needs you, Money and stock, the period's stock at the end, Both, the Share file's Answer sheet, Today and the egg build-up alert. The alert's rule (above 5 days, or 4 / 6 days without a sale) is unchanged; it now judges each ledger by its own days and its words name the ledger ("Big egg ledger: … vs 72,133 added a day = 6.36 days").
