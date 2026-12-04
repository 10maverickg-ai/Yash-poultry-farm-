-- Migration 0056 (V23 B, owner 4 Dec 2026): Meds made simple. Additive only: three new nullable columns, nothing is changed or
-- deleted, no RLS or auth change. The app works before this is applied (it reads these columns through to_jsonb and says
-- "the database needs the V23 update first" for the two things that need them).
--  - medicine_lines.deleted_at: a booster / top-dressing line entered by mistake is HIDDEN (never deleted). Every screen,
--    total and download skips a line that has it.
--  - vaccination_schedule.not_given_reason / not_given_at: a chick plan step marked "Not given / skip", with the owner's short
--    reason (a step that was given keeps using given_date, as before).
BEGIN;
ALTER TABLE medicine_lines       ADD COLUMN IF NOT EXISTS deleted_at       timestamptz;
ALTER TABLE vaccination_schedule ADD COLUMN IF NOT EXISTS not_given_reason text CHECK (not_given_reason IS NULL OR btrim(not_given_reason) <> '');
ALTER TABLE vaccination_schedule ADD COLUMN IF NOT EXISTS not_given_at     timestamptz;
COMMENT ON COLUMN medicine_lines.deleted_at IS 'V23: set when a line entered by mistake is removed on the Meds screen. The line is hidden, never deleted.';
COMMENT ON COLUMN vaccination_schedule.not_given_reason IS 'V23: the owner marked this chick plan step "Not given" with this short reason.';
COMMIT;
